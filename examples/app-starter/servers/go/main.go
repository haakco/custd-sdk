package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"

	custd "github.com/haakco/custd-sdk-go/v3"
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

// TaskStore persists tasks strictly scoped by organisation_id.
type TaskStore interface {
	List(ctx context.Context, orgID string) ([]Task, error)
	Create(ctx context.Context, task Task) (Task, error)
	ToggleComplete(ctx context.Context, orgID, taskID string) (Task, error)
	SetAttachment(ctx context.Context, orgID, taskID, fileID, filename string) (Task, error)
	Get(ctx context.Context, orgID, taskID string) (Task, error)
	Delete(ctx context.Context, orgID, taskID string) error
}

var errTaskNotFound = errors.New("task not found")

// PostgresTaskStore implements TaskStore against the shared tasks table.
type PostgresTaskStore struct{ db *sql.DB }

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
		var t Task
		if err := rows.Scan(&t.ID, &t.OrganisationID, &t.Title, &t.Completed, &t.AttachmentFileID, &t.AttachmentFilename, &t.CreatedBy, &t.CreatedAt, &t.UpdatedAt); err != nil {
			return nil, err
		}
		out = append(out, t)
	}
	return out, rows.Err()
}

func (s *PostgresTaskStore) Create(ctx context.Context, task Task) (Task, error) {
	_, err := s.db.ExecContext(ctx, `
		INSERT INTO tasks (id, organisation_id, title, completed, created_by, created_at, updated_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7)`,
		task.ID, task.OrganisationID, task.Title, task.Completed, task.CreatedBy, task.CreatedAt, task.UpdatedAt)
	return task, err
}

func (s *PostgresTaskStore) ToggleComplete(ctx context.Context, orgID, taskID string) (Task, error) {
	var t Task
	err := s.db.QueryRowContext(ctx, `
		UPDATE tasks SET completed = NOT completed, updated_at = $3
		WHERE id = $1 AND organisation_id = $2
		RETURNING id, organisation_id, title, completed,
		          COALESCE(attachment_file_id, ''), COALESCE(attachment_filename, ''),
		          created_by, created_at, updated_at`,
		taskID, orgID, time.Now().UTC()).Scan(
		&t.ID, &t.OrganisationID, &t.Title, &t.Completed, &t.AttachmentFileID, &t.AttachmentFilename, &t.CreatedBy, &t.CreatedAt, &t.UpdatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return Task{}, errTaskNotFound
	}
	return t, err
}

func (s *PostgresTaskStore) SetAttachment(ctx context.Context, orgID, taskID, fileID, filename string) (Task, error) {
	var t Task
	err := s.db.QueryRowContext(ctx, `
		UPDATE tasks SET attachment_file_id = $3, attachment_filename = $4, updated_at = $5
		WHERE id = $1 AND organisation_id = $2
		RETURNING id, organisation_id, title, completed,
		          COALESCE(attachment_file_id, ''), COALESCE(attachment_filename, ''),
		          created_by, created_at, updated_at`,
		taskID, orgID, fileID, filename, time.Now().UTC()).Scan(
		&t.ID, &t.OrganisationID, &t.Title, &t.Completed, &t.AttachmentFileID, &t.AttachmentFilename, &t.CreatedBy, &t.CreatedAt, &t.UpdatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return Task{}, errTaskNotFound
	}
	return t, err
}

func (s *PostgresTaskStore) Get(ctx context.Context, orgID, taskID string) (Task, error) {
	var t Task
	err := s.db.QueryRowContext(ctx, `
		SELECT id, organisation_id, title, completed,
		       COALESCE(attachment_file_id, ''), COALESCE(attachment_filename, ''),
		       created_by, created_at, updated_at
		FROM tasks WHERE id = $1 AND organisation_id = $2`, taskID, orgID).Scan(
		&t.ID, &t.OrganisationID, &t.Title, &t.Completed, &t.AttachmentFileID, &t.AttachmentFilename, &t.CreatedBy, &t.CreatedAt, &t.UpdatedAt)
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

// MemoryTaskStore backs offline tests without PostgreSQL.
type MemoryTaskStore struct {
	mu    sync.Mutex
	tasks map[string]Task
}

func NewMemoryTaskStore() *MemoryTaskStore {
	return &MemoryTaskStore{tasks: map[string]Task{}}
}

func (m *MemoryTaskStore) List(_ context.Context, orgID string) ([]Task, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	out := []Task{}
	for _, t := range m.tasks {
		if t.OrganisationID == orgID {
			out = append(out, t)
		}
	}
	return out, nil
}

func (m *MemoryTaskStore) Create(_ context.Context, task Task) (Task, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.tasks[task.ID] = task
	return task, nil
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

// Server wires Custd verification, files, and notifications with the task store.
type Server struct {
	custd    *custd.CustdClient
	verifier *custd.ApplicationTokenVerifier
	store    TaskStore
	seq      int64
	mu       sync.Mutex
}

func NewServer(client *custd.CustdClient, store TaskStore) (*Server, error) {
	verifier, err := client.App.Verifier()
	if err != nil {
		return nil, err
	}
	return &Server{custd: client, verifier: verifier, store: store}, nil
}

// SendTaskReminder sends a task email notification through Custd in under 10 lines.
func (s *Server) SendTaskReminder(ctx context.Context, task Task, recipientEmail string) (*custd.AppNotificationSendResult, error) {
	return s.custd.App.Notifications.SendAppNotification(ctx, s.custd.App.EnvironmentID, custd.SendAppNotificationRequest{
		TemplateKey:    "task_reminder",
		SourceKey:      fmt.Sprintf("task-reminder:%s:%s", task.ID, recipientEmail),
		RecipientEmail: recipientEmail,
		Variables:      map[string]any{"taskTitle": task.Title},
	})
}

func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})
	mux.HandleFunc("GET /api/me", s.withPrincipal(func(w http.ResponseWriter, _ *http.Request, p custd.ApplicationPrincipal) {
		writeJSON(w, http.StatusOK, map[string]any{
			"subject": p.Subject, "organisationId": p.OrganisationID, "role": p.Role, "roles": p.Roles,
		})
	}))
	mux.HandleFunc("GET /api/tasks", s.withPrincipal(s.handleListTasks))
	mux.HandleFunc("POST /api/tasks", s.withPrincipal(s.handleCreateTask))
	mux.HandleFunc("POST /api/tasks/{id}/complete", s.withPrincipal(s.handleToggleTask))
	mux.HandleFunc("DELETE /api/tasks/{id}", s.withPrincipal(s.handleDeleteTask))
	mux.HandleFunc("POST /api/tasks/{id}/attachment", s.withPrincipal(s.handleUploadAttachment))
	mux.HandleFunc("GET /api/tasks/{id}/attachment", s.withPrincipal(s.handleDownloadAttachment))
	mux.HandleFunc("POST /api/tasks/{id}/notify", s.withPrincipal(s.handleNotifyTask))
	return mux
}

func (s *Server) withPrincipal(next func(http.ResponseWriter, *http.Request, custd.ApplicationPrincipal)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		token := strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
		principal, err := s.verifier.Verify(r.Context(), strings.TrimSpace(token))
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

func (s *Server) handleCreateTask(w http.ResponseWriter, r *http.Request, p custd.ApplicationPrincipal) {
	var body struct{ Title string `json:"title"` }
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || strings.TrimSpace(body.Title) == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "title_required"})
		return
	}
	s.mu.Lock()
	s.seq++
	id := fmt.Sprintf("task-%d", s.seq)
	s.mu.Unlock()
	now := time.Now().UTC()
	task, err := s.store.Create(r.Context(), Task{
		ID: id, OrganisationID: p.OrganisationID, Title: strings.TrimSpace(body.Title),
		CreatedBy: p.Subject, CreatedAt: now, UpdatedAt: now,
	})
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "store_error"})
		return
	}
	writeJSON(w, http.StatusCreated, task)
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
	writeJSON(w, http.StatusOK, task)
}

func (s *Server) handleDeleteTask(w http.ResponseWriter, r *http.Request, p custd.ApplicationPrincipal) {
	if !isAdmin(p) {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "administrator_required"})
		return
	}
	if err := s.store.Delete(r.Context(), p.OrganisationID, r.PathValue("id")); errors.Is(err, errTaskNotFound) {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "not_found"})
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleUploadAttachment(w http.ResponseWriter, r *http.Request, p custd.ApplicationPrincipal) {
	taskID := r.PathValue("id")
	if _, err := s.store.Get(r.Context(), p.OrganisationID, taskID); errors.Is(err, errTaskNotFound) {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "not_found"})
		return
	}
	filename := r.Header.Get("X-Filename")
	if filename == "" {
		filename = "attachment.bin"
	}
	uploaded, err := s.custd.App.Files.UploadFile(r.Context(), p.OrganisationID, io.LimitReader(r.Body, 10<<20), custd.UploadFileOptions{
		Profile:             "document",
		Filename:            filename,
		DeclaredContentType: r.Header.Get("Content-Type"),
	})
	if err != nil {
		writeJSON(w, http.StatusBadGateway, map[string]string{"error": "upload_failed"})
		return
	}
	task, err := s.store.SetAttachment(r.Context(), p.OrganisationID, taskID, uploaded.FileID, uploaded.OriginalFilename)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "store_error"})
		return
	}
	writeJSON(w, http.StatusOK, task)
}

func (s *Server) handleDownloadAttachment(w http.ResponseWriter, r *http.Request, p custd.ApplicationPrincipal) {
	task, err := s.store.Get(r.Context(), p.OrganisationID, r.PathValue("id"))
	if errors.Is(err, errTaskNotFound) || task.AttachmentFileID == "" {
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
	var body struct{ RecipientEmail string `json:"recipientEmail"` }
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || strings.TrimSpace(body.RecipientEmail) == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "recipient_email_required"})
		return
	}
	res, err := s.SendTaskReminder(r.Context(), task, strings.TrimSpace(body.RecipientEmail))
	if err != nil {
		writeJSON(w, http.StatusBadGateway, map[string]string{"error": "notify_failed"})
		return
	}
	writeJSON(w, http.StatusAccepted, map[string]string{"status": res.State, "sourceKey": res.SourceKey})
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func main() {
	client, err := custd.FromEnvironment()
	if err != nil {
		log.Fatalf("custd.FromEnvironment: %v", err)
	}
	defer func() { _ = client.Close(context.Background()) }()

	var store TaskStore = NewMemoryTaskStore()
	if dsn := os.Getenv("DATABASE_URL"); dsn != "" {
		db, err := sql.Open("postgres", dsn)
		if err != nil {
			log.Fatalf("sql.Open: %v", err)
		}
		store = &PostgresTaskStore{db: db}
	}

	srv, err := NewServer(client, store)
	if err != nil {
		log.Fatalf("NewServer: %v", err)
	}
	addr := ":8080"
	if port := os.Getenv("PORT"); port != "" {
		addr = ":" + port
	}
	log.Printf("app-starter Go server listening on %s", addr)
	log.Fatal(http.ListenAndServe(addr, srv.Handler()))
}
