package main

import (
	"bytes"
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"os/signal"
	"sort"
	"strings"
	"sync"
	"syscall"
	"time"

	custd "github.com/haakco/custd-sdk-go/v3"
	_ "github.com/jackc/pgx/v5/stdlib"
)

const (
	maxJSONBodyBytes       = 1 << 20
	maxAttachmentBytes     = 10 << 20
	maxAttachmentJSONBytes = 14 << 20
)

// Task is one organisation-scoped task row from migrations/001_tasks.sql.
type Task struct {
	ID                 string    `json:"id"`
	OrganisationID     string    `json:"organisationId"`
	Title              string    `json:"title"`
	Completed          bool      `json:"completed"`
	AttachmentFileID   string    `json:"attachmentFileId,omitempty"`
	AttachmentFilename string    `json:"attachmentFilename,omitempty"`
	CreatedBy          string    `json:"createdBy"`
	CreatedAt          time.Time `json:"createdAt"`
	UpdatedAt          time.Time `json:"updatedAt"`
}

// TaskPatch holds optional fields for PATCH /api/tasks/{id}.
type TaskPatch struct {
	Title     *string `json:"title,omitempty"`
	Completed *bool   `json:"completed,omitempty"`
}

// OrgDigest summarizes open and completed tasks for one organisation.
type OrgDigest struct {
	OrganisationID string `json:"organisationId"`
	OpenCount      int    `json:"openCount"`
	CompletedCount int    `json:"completedCount"`
	TotalCount     int    `json:"totalCount"`
}

// DigestReport is the structured summary emitted by the scheduled daily digest.
type DigestReport struct {
	Event          string      `json:"event"`
	Storage        string      `json:"storage"`
	Organisations  []OrgDigest `json:"organisations"`
	TotalTasks     int         `json:"totalTasks"`
	OpenTasks      int         `json:"openTasks"`
	CompletedTasks int         `json:"completedTasks"`
	Notified       int         `json:"notified"`
	GeneratedAt    time.Time   `json:"generatedAt"`
}

// TaskStore persists tasks strictly scoped by organisation_id.
type TaskStore interface {
	StorageName() string
	List(ctx context.Context, orgID string) ([]Task, error)
	SummarizeByOrganisation(ctx context.Context) ([]OrgDigest, error)
	Create(ctx context.Context, task Task) (Task, error)
	// CreateMissing stores the tasks whose ID is not stored yet, so a repeated import changes nothing.
	CreateMissing(ctx context.Context, tasks []Task) error
	DeleteImported(ctx context.Context, orgID, importID string) error
	Update(ctx context.Context, orgID, taskID string, patch TaskPatch) (Task, error)
	ToggleComplete(ctx context.Context, orgID, taskID string) (Task, error)
	SetAttachment(ctx context.Context, orgID, taskID, fileID, filename string) (Task, error)
	Get(ctx context.Context, orgID, taskID string) (Task, error)
	Delete(ctx context.Context, orgID, taskID string) error
}

var (
	errTaskNotFound    = errors.New("task not found")
	errPayloadTooLarge = errors.New("payload too large")
)

// PostgresTaskStore implements TaskStore against the shared tasks table.
type PostgresTaskStore struct{ db *sql.DB }

// NewPostgresTaskStore opens a pgx-backed sql.DB pool and verifies connectivity.
func NewPostgresTaskStore(ctx context.Context, dsn string) (*PostgresTaskStore, error) {
	db, err := sql.Open("pgx", dsn)
	if err != nil {
		return nil, fmt.Errorf("open postgres: %w", err)
	}
	db.SetMaxOpenConns(10)
	db.SetMaxIdleConns(5)
	db.SetConnMaxLifetime(30 * time.Minute)
	pingCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	if err := db.PingContext(pingCtx); err != nil {
		_ = db.Close()
		return nil, fmt.Errorf("ping postgres: %w", err)
	}
	return &PostgresTaskStore{db: db}, nil
}

func (s *PostgresTaskStore) Close() error { return s.db.Close() }

func (s *PostgresTaskStore) StorageName() string { return "postgres" }

func scanTask(scanner interface{ Scan(dest ...any) error }) (Task, error) {
	var t Task
	err := scanner.Scan(
		&t.ID, &t.OrganisationID, &t.Title, &t.Completed,
		&t.AttachmentFileID, &t.AttachmentFilename,
		&t.CreatedBy, &t.CreatedAt, &t.UpdatedAt,
	)
	return t, err
}

func (s *PostgresTaskStore) List(ctx context.Context, orgID string) ([]Task, error) {
	rows, err := s.db.QueryContext(ctx, `
		SELECT id, organisation_id, title, completed,
		       COALESCE(attachment_file_id, ''), COALESCE(attachment_filename, ''),
		       created_by, created_at, updated_at
		FROM tasks WHERE organisation_id = $1 ORDER BY created_at DESC`, orgID)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	out := []Task{}
	for rows.Next() {
		t, err := scanTask(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, t)
	}
	return out, rows.Err()
}

func (s *PostgresTaskStore) SummarizeByOrganisation(ctx context.Context) ([]OrgDigest, error) {
	rows, err := s.db.QueryContext(ctx, `
		SELECT organisation_id,
		       COUNT(*) FILTER (WHERE NOT completed) AS open_count,
		       COUNT(*) FILTER (WHERE completed) AS completed_count
		FROM tasks
		GROUP BY organisation_id
		ORDER BY organisation_id ASC`)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	out := []OrgDigest{}
	for rows.Next() {
		var item OrgDigest
		if err := rows.Scan(&item.OrganisationID, &item.OpenCount, &item.CompletedCount); err != nil {
			return nil, err
		}
		item.TotalCount = item.OpenCount + item.CompletedCount
		out = append(out, item)
	}
	return out, rows.Err()
}

func (s *PostgresTaskStore) Create(ctx context.Context, task Task) (Task, error) {
	t, err := scanTask(s.db.QueryRowContext(ctx, `
		INSERT INTO tasks (id, organisation_id, title, completed, created_by, created_at, updated_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
		RETURNING id, organisation_id, title, completed,
		          COALESCE(attachment_file_id, ''), COALESCE(attachment_filename, ''),
		          created_by, created_at, updated_at`,
		task.ID, task.OrganisationID, task.Title, task.Completed, task.CreatedBy, task.CreatedAt, task.UpdatedAt))
	return t, err
}

func (s *PostgresTaskStore) CreateMissing(ctx context.Context, tasks []Task) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()
	for _, t := range tasks {
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO tasks (id, organisation_id, title, completed, created_by, created_at, updated_at)
			VALUES ($1, $2, $3, $4, $5, $6, $7)
			ON CONFLICT (id) DO NOTHING`,
			t.ID, t.OrganisationID, t.Title, t.Completed, t.CreatedBy, t.CreatedAt, t.UpdatedAt); err != nil {
			return err
		}
	}
	return tx.Commit()
}

func (s *PostgresTaskStore) DeleteImported(ctx context.Context, orgID, importID string) error {
	_, err := s.db.ExecContext(ctx, `DELETE FROM tasks WHERE organisation_id = $1 AND starts_with(id, $2)`,
		orgID, importedTaskPrefix(importID))
	return err
}

func (s *PostgresTaskStore) Update(ctx context.Context, orgID, taskID string, patch TaskPatch) (Task, error) {
	t, err := scanTask(s.db.QueryRowContext(ctx, `
		UPDATE tasks
		SET title = COALESCE($3, title),
		    completed = COALESCE($4, completed),
		    updated_at = $5
		WHERE id = $1 AND organisation_id = $2
		RETURNING id, organisation_id, title, completed,
		          COALESCE(attachment_file_id, ''), COALESCE(attachment_filename, ''),
		          created_by, created_at, updated_at`,
		taskID, orgID, patch.Title, patch.Completed, time.Now().UTC()))
	if errors.Is(err, sql.ErrNoRows) {
		return Task{}, errTaskNotFound
	}
	return t, err
}

func (s *PostgresTaskStore) ToggleComplete(ctx context.Context, orgID, taskID string) (Task, error) {
	t, err := scanTask(s.db.QueryRowContext(ctx, `
		UPDATE tasks SET completed = NOT completed, updated_at = $3
		WHERE id = $1 AND organisation_id = $2
		RETURNING id, organisation_id, title, completed,
		          COALESCE(attachment_file_id, ''), COALESCE(attachment_filename, ''),
		          created_by, created_at, updated_at`,
		taskID, orgID, time.Now().UTC()))
	if errors.Is(err, sql.ErrNoRows) {
		return Task{}, errTaskNotFound
	}
	return t, err
}

func (s *PostgresTaskStore) SetAttachment(ctx context.Context, orgID, taskID, fileID, filename string) (Task, error) {
	t, err := scanTask(s.db.QueryRowContext(ctx, `
		UPDATE tasks SET attachment_file_id = $3, attachment_filename = $4, updated_at = $5
		WHERE id = $1 AND organisation_id = $2
		RETURNING id, organisation_id, title, completed,
		          COALESCE(attachment_file_id, ''), COALESCE(attachment_filename, ''),
		          created_by, created_at, updated_at`,
		taskID, orgID, fileID, filename, time.Now().UTC()))
	if errors.Is(err, sql.ErrNoRows) {
		return Task{}, errTaskNotFound
	}
	return t, err
}

func (s *PostgresTaskStore) Get(ctx context.Context, orgID, taskID string) (Task, error) {
	t, err := scanTask(s.db.QueryRowContext(ctx, `
		SELECT id, organisation_id, title, completed,
		       COALESCE(attachment_file_id, ''), COALESCE(attachment_filename, ''),
		       created_by, created_at, updated_at
		FROM tasks WHERE id = $1 AND organisation_id = $2`, taskID, orgID))
	if errors.Is(err, sql.ErrNoRows) {
		return Task{}, errTaskNotFound
	}
	return t, err
}

func (s *PostgresTaskStore) Delete(ctx context.Context, orgID, taskID string) error {
	res, err := s.db.ExecContext(ctx, `DELETE FROM tasks WHERE id = $1 AND organisation_id = $2`, taskID, orgID)
	if err != nil {
		return err
	}
	n, _ := res.RowsAffected()
	if n == 0 {
		return errTaskNotFound
	}
	return nil
}

// MemoryTaskStore backs offline tests and local development without PostgreSQL.
type MemoryTaskStore struct {
	mu    sync.Mutex
	tasks map[string]Task
}

func NewMemoryTaskStore() *MemoryTaskStore {
	return &MemoryTaskStore{tasks: map[string]Task{}}
}

func (m *MemoryTaskStore) StorageName() string { return "memory" }

func (m *MemoryTaskStore) List(_ context.Context, orgID string) ([]Task, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	out := []Task{}
	for _, t := range m.tasks {
		if t.OrganisationID == orgID {
			out = append(out, t)
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].CreatedAt.After(out[j].CreatedAt) })
	return out, nil
}

func (m *MemoryTaskStore) SummarizeByOrganisation(_ context.Context) ([]OrgDigest, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	byOrg := map[string]*OrgDigest{}
	for _, t := range m.tasks {
		entry, ok := byOrg[t.OrganisationID]
		if !ok {
			entry = &OrgDigest{OrganisationID: t.OrganisationID}
			byOrg[t.OrganisationID] = entry
		}
		if t.Completed {
			entry.CompletedCount++
		} else {
			entry.OpenCount++
		}
		entry.TotalCount++
	}
	out := make([]OrgDigest, 0, len(byOrg))
	for _, entry := range byOrg {
		out = append(out, *entry)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].OrganisationID < out[j].OrganisationID })
	return out, nil
}

func (m *MemoryTaskStore) Create(_ context.Context, task Task) (Task, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.tasks[task.ID] = task
	return task, nil
}

func (m *MemoryTaskStore) CreateMissing(_ context.Context, tasks []Task) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, t := range tasks {
		if _, stored := m.tasks[t.ID]; !stored {
			m.tasks[t.ID] = t
		}
	}
	return nil
}

func (m *MemoryTaskStore) DeleteImported(_ context.Context, orgID, importID string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	for id, t := range m.tasks {
		if t.OrganisationID == orgID && strings.HasPrefix(id, importedTaskPrefix(importID)) {
			delete(m.tasks, id)
		}
	}
	return nil
}

func (m *MemoryTaskStore) Update(_ context.Context, orgID, taskID string, patch TaskPatch) (Task, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	t, ok := m.tasks[taskID]
	if !ok || t.OrganisationID != orgID {
		return Task{}, errTaskNotFound
	}
	if patch.Title != nil {
		t.Title = *patch.Title
	}
	if patch.Completed != nil {
		t.Completed = *patch.Completed
	}
	t.UpdatedAt = time.Now().UTC()
	m.tasks[taskID] = t
	return t, nil
}

func (m *MemoryTaskStore) ToggleComplete(_ context.Context, orgID, taskID string) (Task, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	t, ok := m.tasks[taskID]
	if !ok || t.OrganisationID != orgID {
		return Task{}, errTaskNotFound
	}
	t.Completed = !t.Completed
	t.UpdatedAt = time.Now().UTC()
	m.tasks[taskID] = t
	return t, nil
}

func (m *MemoryTaskStore) SetAttachment(_ context.Context, orgID, taskID, fileID, filename string) (Task, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	t, ok := m.tasks[taskID]
	if !ok || t.OrganisationID != orgID {
		return Task{}, errTaskNotFound
	}
	t.AttachmentFileID = fileID
	t.AttachmentFilename = filename
	t.UpdatedAt = time.Now().UTC()
	m.tasks[taskID] = t
	return t, nil
}

func (m *MemoryTaskStore) Get(_ context.Context, orgID, taskID string) (Task, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	t, ok := m.tasks[taskID]
	if !ok || t.OrganisationID != orgID {
		return Task{}, errTaskNotFound
	}
	return t, nil
}

func (m *MemoryTaskStore) Delete(_ context.Context, orgID, taskID string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	t, ok := m.tasks[taskID]
	if !ok || t.OrganisationID != orgID {
		return errTaskNotFound
	}
	delete(m.tasks, taskID)
	return nil
}

func newTaskID() string {
	var raw [16]byte
	if _, err := rand.Read(raw[:]); err != nil {
		return fmt.Sprintf("task-%d", time.Now().UnixNano())
	}
	return "task-" + hex.EncodeToString(raw[:])
}

// importedTaskPrefix starts the ID of every task from one import. The row number completes it, so each row
// becomes at most one task however often the import is handed over.
func importedTaskPrefix(importID string) string { return "task-import-" + importID + "-" }

// Server wires Custd verification, files, and notifications with the task store.
type Server struct {
	custd    *custd.CustdClient
	gateway  *custd.AppUserGateway
	verifier *custd.ApplicationTokenVerifier
	store    TaskStore
}

func NewServer(client *custd.CustdClient, store TaskStore) (*Server, error) {
	verifier, err := client.App.Verifier()
	if err != nil {
		return nil, err
	}
	server := &Server{custd: client, verifier: verifier, store: store}
	server.gateway, err = custd.NewAppUserGateway(client.App, custd.AppUserGatewayConfig{
		Imports: custd.AppUserGatewayImports{
			Fields: []custd.AppUserImportField{{
				FieldRule: custd.FieldRule{Name: "title", Type: "string", Required: new(true)}, Label: "Task title",
			}},
			OnCommitted: server.createImportedTasks,
			OnUndone: func(ctx context.Context, p custd.ApplicationPrincipal, importID string) error {
				return store.DeleteImported(ctx, p.OrganisationID, importID)
			},
		},
	})
	return server, err
}

func (s *Server) createImportedTasks(
	ctx context.Context, p custd.ApplicationPrincipal, importID string, rows []custd.AppUserImportedRow,
) error {
	now := time.Now().UTC()
	tasks := make([]Task, 0, len(rows))
	for _, row := range rows {
		title, _ := row.Values["title"].(string)
		tasks = append(tasks, Task{
			ID: fmt.Sprintf("%s%d", importedTaskPrefix(importID), row.RowNumber), OrganisationID: p.OrganisationID,
			Title: strings.TrimSpace(title), CreatedBy: p.Subject, CreatedAt: now, UpdatedAt: now,
		})
	}
	return s.store.CreateMissing(ctx, tasks)
}

// SendTaskReminder emails a task reminder through Custd. It needs no template: Custd sends the title and body.
func (s *Server) SendTaskReminder(ctx context.Context, task Task, recipientEmail string) (*custd.NotifyResult, error) {
	result, err := s.custd.App.Inbox.Notify(ctx, custd.NotifyRequest{
		SourceKey: fmt.Sprintf("task-reminder:%s:%s", task.ID, recipientEmail),
		EventKey:  "task.reminder",
		// The address may belong to someone without an account, so it stands in for the person.
		RecipientSubject:  recipientEmail,
		RecipientEmail:    recipientEmail,
		PreferredChannels: []string{"email"},
		Title:             "Reminder: " + task.Title,
		Body:              fmt.Sprintf("The task %q is waiting for you.", task.Title),
	})
	if err == nil && result.ChosenChannel != "email" {
		err = fmt.Errorf("reminder was not sent: %s", result.Status)
	}
	return result, err
}

func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "storage": s.store.StorageName()})
	})
	mux.Handle(custd.AppUserGatewayPrefix+"/", http.StripPrefix(custd.AppUserGatewayPrefix, s.gateway))
	mux.HandleFunc("GET /api/me", s.withPrincipal(func(w http.ResponseWriter, _ *http.Request, p custd.ApplicationPrincipal) {
		writeJSON(w, http.StatusOK, map[string]any{
			"subject": p.Subject, "organisationId": p.OrganisationID, "role": p.Role, "roles": p.Roles,
		})
	}))
	mux.HandleFunc("GET /api/tasks", s.withPrincipal(s.handleListTasks))
	mux.HandleFunc("POST /api/tasks", s.withPrincipal(s.handleCreateTask))
	mux.HandleFunc("PATCH /api/tasks/{id}", s.withPrincipal(s.handlePatchTask))
	mux.HandleFunc("POST /api/tasks/{id}/complete", s.withPrincipal(s.handleToggleTask))
	mux.HandleFunc("DELETE /api/tasks/{id}", s.withPrincipal(s.handleDeleteTask))
	mux.HandleFunc("POST /api/tasks/{id}/attachment", s.withPrincipal(s.handleUploadAttachment))
	mux.HandleFunc("GET /api/tasks/{id}/attachment", s.withPrincipal(s.handleDownloadAttachment))
	mux.HandleFunc("POST /api/tasks/{id}/remind", s.withPrincipal(s.handleRemindTask))
	mux.HandleFunc("POST /api/tasks/{id}/notify", s.withPrincipal(s.handleNotifyTask))
	return mux
}

func extractBearerToken(header string) string {
	if len(header) > 7 && strings.EqualFold(header[:7], "Bearer ") {
		return strings.TrimSpace(header[7:])
	}
	return ""
}

func (s *Server) withPrincipal(next func(http.ResponseWriter, *http.Request, custd.ApplicationPrincipal)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		token := extractBearerToken(r.Header.Get("Authorization"))
		principal, err := s.verifier.Verify(r.Context(), token)
		if err != nil {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
			return
		}
		next(w, r, principal)
	}
}

func isAdmin(p custd.ApplicationPrincipal) bool {
	if p.Role == "administrator" {
		return true
	}
	for _, r := range p.Roles {
		if r == "administrator" {
			return true
		}
	}
	return false
}

func (s *Server) handleListTasks(w http.ResponseWriter, r *http.Request, p custd.ApplicationPrincipal) {
	tasks, err := s.store.List(r.Context(), p.OrganisationID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "store_error"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"tasks": tasks})
}

func decodeJSONBody(w http.ResponseWriter, r *http.Request, dst any, badRequestCode string) bool {
	r.Body = http.MaxBytesReader(w, r.Body, maxJSONBodyBytes)
	if err := json.NewDecoder(r.Body).Decode(dst); err != nil {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			writeJSON(w, http.StatusRequestEntityTooLarge, map[string]string{"error": "payload_too_large"})
			return false
		}
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": badRequestCode})
		return false
	}
	return true
}

func (s *Server) handleCreateTask(w http.ResponseWriter, r *http.Request, p custd.ApplicationPrincipal) {
	var body struct {
		Title string `json:"title"`
	}
	if !decodeJSONBody(w, r, &body, "title_required") {
		return
	}
	if strings.TrimSpace(body.Title) == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "title_required"})
		return
	}
	now := time.Now().UTC()
	task, err := s.store.Create(r.Context(), Task{
		ID: newTaskID(), OrganisationID: p.OrganisationID, Title: strings.TrimSpace(body.Title),
		CreatedBy: p.Subject, CreatedAt: now, UpdatedAt: now,
	})
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "store_error"})
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"task": task})
}

func (s *Server) handlePatchTask(w http.ResponseWriter, r *http.Request, p custd.ApplicationPrincipal) {
	var patch TaskPatch
	if !decodeJSONBody(w, r, &patch, "invalid_json") {
		return
	}
	if patch.Title != nil {
		trimmed := strings.TrimSpace(*patch.Title)
		if trimmed == "" {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "title_required"})
			return
		}
		patch.Title = &trimmed
	}
	task, err := s.store.Update(r.Context(), p.OrganisationID, r.PathValue("id"), patch)
	if errors.Is(err, errTaskNotFound) {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "not_found"})
		return
	}
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "store_error"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"task": task})
}

func (s *Server) handleToggleTask(w http.ResponseWriter, r *http.Request, p custd.ApplicationPrincipal) {
	task, err := s.store.ToggleComplete(r.Context(), p.OrganisationID, r.PathValue("id"))
	if errors.Is(err, errTaskNotFound) {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "not_found"})
		return
	}
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "store_error"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"task": task})
}

func (s *Server) handleDeleteTask(w http.ResponseWriter, r *http.Request, p custd.ApplicationPrincipal) {
	if !isAdmin(p) {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "administrator_required"})
		return
	}
	err := s.store.Delete(r.Context(), p.OrganisationID, r.PathValue("id"))
	if errors.Is(err, errTaskNotFound) {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "not_found"})
		return
	}
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "store_error"})
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func parseAttachmentPayload(w http.ResponseWriter, r *http.Request) (filename, contentType string, data []byte, err error) {
	reqCT := strings.ToLower(strings.TrimSpace(strings.Split(r.Header.Get("Content-Type"), ";")[0]))
	limit := int64(maxAttachmentBytes)
	if reqCT == "application/json" {
		limit = maxAttachmentJSONBytes
	}
	r.Body = http.MaxBytesReader(w, r.Body, limit)
	raw, err := io.ReadAll(r.Body)
	if err != nil {
		return "", "", nil, err
	}
	if reqCT == "application/json" {
		var body struct {
			Filename      string `json:"filename"`
			ContentType   string `json:"contentType"`
			ContentBase64 string `json:"contentBase64"`
		}
		if err := json.Unmarshal(raw, &body); err != nil || strings.TrimSpace(body.ContentBase64) == "" {
			return "", "", nil, errors.New("invalid_attachment")
		}
		decoded, err := base64.StdEncoding.DecodeString(strings.TrimSpace(body.ContentBase64))
		if err != nil {
			return "", "", nil, errors.New("invalid_attachment")
		}
		if len(decoded) > maxAttachmentBytes {
			return "", "", nil, errPayloadTooLarge
		}
		filename = strings.TrimSpace(body.Filename)
		contentType = strings.TrimSpace(body.ContentType)
		data = decoded
	} else {
		filename = strings.TrimSpace(r.Header.Get("X-Filename"))
		contentType = strings.TrimSpace(r.Header.Get("Content-Type"))
		data = raw
	}
	if filename == "" {
		filename = "attachment.bin"
	}
	if contentType == "" {
		contentType = "application/octet-stream"
	}
	return filename, contentType, data, nil
}

func (s *Server) handleUploadAttachment(w http.ResponseWriter, r *http.Request, p custd.ApplicationPrincipal) {
	taskID := r.PathValue("id")
	if _, err := s.store.Get(r.Context(), p.OrganisationID, taskID); errors.Is(err, errTaskNotFound) {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "not_found"})
		return
	} else if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "store_error"})
		return
	}
	filename, contentType, data, err := parseAttachmentPayload(w, r)
	if err != nil {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) || errors.Is(err, errPayloadTooLarge) {
			writeJSON(w, http.StatusRequestEntityTooLarge, map[string]string{"error": "payload_too_large"})
			return
		}
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid_attachment"})
		return
	}
	uploaded, err := s.custd.App.Files.UploadFile(r.Context(), p.OrganisationID, bytes.NewReader(data), custd.UploadFileOptions{
		Profile:             "document",
		Filename:            filename,
		DeclaredContentType: contentType,
	})
	if err != nil {
		writeJSON(w, http.StatusBadGateway, map[string]string{"error": "upload_failed"})
		return
	}
	task, err := s.store.SetAttachment(r.Context(), p.OrganisationID, taskID, uploaded.FileID, uploaded.OriginalFilename)
	if errors.Is(err, errTaskNotFound) {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "not_found"})
		return
	}
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "store_error"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"task": task})
}

func (s *Server) handleDownloadAttachment(w http.ResponseWriter, r *http.Request, p custd.ApplicationPrincipal) {
	task, err := s.store.Get(r.Context(), p.OrganisationID, r.PathValue("id"))
	if errors.Is(err, errTaskNotFound) {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "not_found"})
		return
	}
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "store_error"})
		return
	}
	if task.AttachmentFileID == "" {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "not_found"})
		return
	}
	grant, err := s.custd.App.Files.CreateDownloadGrant(r.Context(), p.OrganisationID, task.AttachmentFileID, custd.CreateDownloadGrantRequest{
		Disposition: "attachment",
		TTLSeconds:  300,
	})
	if err != nil {
		writeJSON(w, http.StatusBadGateway, map[string]string{"error": "grant_failed"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"downloadUrl": grant.DownloadURL})
}

func (s *Server) handleRemindTask(w http.ResponseWriter, r *http.Request, p custd.ApplicationPrincipal) {
	task, err := s.store.Get(r.Context(), p.OrganisationID, r.PathValue("id"))
	if errors.Is(err, errTaskNotFound) {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "not_found"})
		return
	}
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "store_error"})
		return
	}
	var body struct {
		RecipientEmail string `json:"recipientEmail"`
	}
	if !decodeJSONBody(w, r, &body, "recipient_email_required") {
		return
	}
	if strings.TrimSpace(body.RecipientEmail) == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "recipient_email_required"})
		return
	}
	res, err := s.SendTaskReminder(r.Context(), task, strings.TrimSpace(body.RecipientEmail))
	if err != nil {
		writeJSON(w, http.StatusBadGateway, map[string]string{"error": "notify_failed"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"notificationId": res.NotificationID})
}

func (s *Server) handleNotifyTask(w http.ResponseWriter, r *http.Request, p custd.ApplicationPrincipal) {
	if !isAdmin(p) {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "administrator_required"})
		return
	}
	task, err := s.store.Get(r.Context(), p.OrganisationID, r.PathValue("id"))
	if errors.Is(err, errTaskNotFound) {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "not_found"})
		return
	}
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "store_error"})
		return
	}
	var body struct {
		RecipientEmail string `json:"recipientEmail"`
	}
	if !decodeJSONBody(w, r, &body, "recipient_email_required") {
		return
	}
	if strings.TrimSpace(body.RecipientEmail) == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "recipient_email_required"})
		return
	}
	res, err := s.SendTaskReminder(r.Context(), task, strings.TrimSpace(body.RecipientEmail))
	if err != nil {
		writeJSON(w, http.StatusBadGateway, map[string]string{"error": "notify_failed"})
		return
	}
	writeJSON(w, http.StatusAccepted, map[string]string{
		"status":         res.Status,
		"notificationId": res.NotificationID,
	})
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

// RunDailyDigest counts open and completed tasks across organisations and optionally sends a Custd digest notification.
func RunDailyDigest(ctx context.Context, store TaskStore, client *custd.CustdClient, recipientEmail string) (DigestReport, error) {
	orgs, err := store.SummarizeByOrganisation(ctx)
	if err != nil {
		return DigestReport{}, fmt.Errorf("summarize tasks: %w", err)
	}
	now := time.Now().UTC()
	report := DigestReport{
		Event:         "daily_digest",
		Storage:       store.StorageName(),
		Organisations: orgs,
		GeneratedAt:   now,
	}
	for _, org := range orgs {
		report.OpenTasks += org.OpenCount
		report.CompletedTasks += org.CompletedCount
		report.TotalTasks += org.TotalCount
	}
	recipient := strings.TrimSpace(recipientEmail)
	if client != nil && recipient != "" {
		result, err := client.App.Inbox.Notify(ctx, custd.NotifyRequest{
			SourceKey:         fmt.Sprintf("daily-digest:%s:%s", now.Format("2006-01-02"), recipient),
			EventKey:          "task.daily_digest",
			RecipientSubject:  recipient,
			RecipientEmail:    recipient,
			PreferredChannels: []string{"email"},
			Title:             fmt.Sprintf("Daily task digest: %d open tasks", report.OpenTasks),
			Body: fmt.Sprintf(
				"Daily digest across %d organisations: %d open, %d completed (%d total).",
				len(orgs), report.OpenTasks, report.CompletedTasks, report.TotalTasks,
			),
		})
		if err != nil {
			return DigestReport{}, fmt.Errorf("send digest notification: %w", err)
		}
		if result.ChosenChannel != "email" {
			return DigestReport{}, fmt.Errorf("digest notification was not sent: %s", result.Status)
		}
		report.Notified = 1
	}
	return report, nil
}

func main() {
	runDigest := flag.Bool("run-digest", false, "run scheduled task digest and exit")
	digestFlag := flag.Bool("digest", false, "run scheduled task digest and exit")
	flag.Parse()

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	var store TaskStore = NewMemoryTaskStore()
	if dsn := strings.TrimSpace(os.Getenv("DATABASE_URL")); dsn != "" {
		pgStore, err := NewPostgresTaskStore(ctx, dsn)
		if err != nil {
			log.Fatalf("NewPostgresTaskStore: %v", err)
		}
		defer func() { _ = pgStore.Close() }()
		store = pgStore
	}

	if *runDigest || *digestFlag {
		var client *custd.CustdClient
		recipient := strings.TrimSpace(os.Getenv("DIGEST_RECIPIENT_EMAIL"))
		if recipient != "" {
			c, err := custd.FromEnvironment()
			if err != nil {
				log.Fatalf("custd.FromEnvironment: %v", err)
			}
			defer func() { _ = c.Close(context.Background()) }()
			client = c
		}
		report, err := RunDailyDigest(ctx, store, client, recipient)
		if err != nil {
			log.Fatalf("RunDailyDigest: %v", err)
		}
		encoded, err := json.Marshal(report)
		if err != nil {
			log.Fatalf("marshal digest report: %v", err)
		}
		fmt.Println(string(encoded))
		return
	}

	client, err := custd.FromEnvironment()
	if err != nil {
		log.Fatalf("custd.FromEnvironment: %v", err)
	}
	defer func() { _ = client.Close(context.Background()) }()

	srv, err := NewServer(client, store)
	if err != nil {
		log.Fatalf("NewServer: %v", err)
	}
	host := strings.TrimSpace(os.Getenv("HOST"))
	port := strings.TrimSpace(os.Getenv("PORT"))
	if port == "" {
		port = "8080"
	}
	addr := host + ":" + port
	httpServer := &http.Server{
		Addr:              addr,
		Handler:           srv.Handler(),
		ReadHeaderTimeout: 10 * time.Second,
	}
	go func() {
		<-ctx.Done()
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = httpServer.Shutdown(shutdownCtx)
	}()

	log.Printf("app-starter Go server listening on %s (storage=%s)", addr, store.StorageName())
	if err := httpServer.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatalf("ListenAndServe: %v", err)
	}
}
