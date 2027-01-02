package main

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"regexp"
	"slices"
	"strings"
	"time"

	custd "github.com/haakco/custd-sdk-go/v3"
)

const maxJSONBytes = 1 << 20

// Server answers the web app. Custd checks who is asking; the store holds the tasks.
type Server struct {
	custd   *custd.CustdClient
	signIns []signInCheck
	store   TaskStore
}

// signInCheck checks the tokens of one audience. Its gateway accepts the same tokens.
type signInCheck struct {
	verifier *custd.ApplicationTokenVerifier
	gateway  http.Handler
}

// NewHandler routes every request. Everything under /api/ needs a Custd sign-in.
func NewHandler(client *custd.CustdClient, store TaskStore) (http.Handler, error) {
	signIns, err := newSignIns(client.App, store)
	if err != nil {
		return nil, err
	}
	s := &Server{custd: client, signIns: signIns, store: store}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "storage": s.store.StorageName()})
	})
	// No sign-in: it answers each caller with that caller's own address.
	mux.HandleFunc("GET /api/visitor", showVisitor)
	mux.Handle("GET /api/me", s.signedIn(s.showMe))
	mux.Handle("GET /api/tasks", s.signedIn(s.listTasks))
	mux.Handle("POST /api/tasks", s.signedIn(s.createTask))
	mux.Handle("PATCH /api/tasks/{id}", s.signedIn(s.changeTask))
	mux.Handle("DELETE /api/tasks/{id}", s.signedIn(administratorsOnly(s.deleteTask)))
	mux.Handle("POST /api/tasks/{id}/complete", s.signedIn(s.toggleTask))
	mux.Handle("PUT /api/tasks/{id}/attachment", s.signedIn(s.uploadAttachment))
	mux.Handle("GET /api/tasks/{id}/attachment", s.signedIn(s.linkAttachment))
	mux.Handle("POST /api/tasks/{id}/notify", s.signedIn(administratorsOnly(s.sendReminder)))
	mux.HandleFunc(custd.AppUserGatewayPrefix+"/", s.serveGateway)
	mux.Handle("/api/", s.signedIn(func(http.ResponseWriter, *http.Request, custd.ApplicationPrincipal) error {
		return errTaskNotFound
	}))
	return mux, nil
}

// newSignIns accepts the tokens of the web app and, when the app has them, of its command line tool and desktop app:
// Custd gives native apps their own audience.
func newSignIns(app *custd.AppClient, store TaskStore) ([]signInCheck, error) {
	builds := []func() (*custd.ApplicationTokenVerifier, error){app.Verifier}
	if app.ApplicationNativeAudience != "" {
		builds = append(builds, app.NativeVerifier)
	}
	signIns := make([]signInCheck, 0, len(builds))
	for _, build := range builds {
		verifier, err := build()
		if err != nil {
			return nil, err
		}
		gateway, err := newGateway(app, verifier, store)
		if err != nil {
			return nil, err
		}
		signIns = append(signIns, signInCheck{verifier: verifier, gateway: gateway})
	}
	return signIns, nil
}

// checkSignIn says who sent the request, and which gateway accepts them.
func (s *Server) checkSignIn(r *http.Request) (custd.ApplicationPrincipal, http.Handler, error) {
	scheme, token, _ := strings.Cut(r.Header.Get("Authorization"), " ")
	if strings.EqualFold(scheme, "Bearer") {
		for _, check := range s.signIns {
			if principal, err := check.verifier.Verify(r.Context(), token); err == nil {
				return principal, check.gateway, nil
			}
		}
	}
	return custd.ApplicationPrincipal{}, nil, refuse(http.StatusUnauthorized, "unauthorized")
}

func (s *Server) serveGateway(w http.ResponseWriter, r *http.Request) {
	_, gateway, err := s.checkSignIn(r)
	if err != nil {
		writeError(w, r, err)
		return
	}
	gateway.ServeHTTP(w, r)
}

// handler answers a signed-in person. An error it returns becomes the reply: see writeError.
type handler func(w http.ResponseWriter, r *http.Request, p custd.ApplicationPrincipal) error

// signedIn checks the Custd sign-in before anything else, so a stranger's body is never read.
func (s *Server) signedIn(next handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		principal, _, err := s.checkSignIn(r)
		if err == nil {
			err = next(w, r, principal)
		}
		if err != nil {
			writeError(w, r, err)
		}
	})
}

func administratorsOnly(next handler) handler {
	return func(w http.ResponseWriter, r *http.Request, p custd.ApplicationPrincipal) error {
		if p.Role != "administrator" && !slices.Contains(p.Roles, "administrator") {
			return refuse(http.StatusForbidden, "administrator_required")
		}
		return next(w, r, p)
	}
}

func (s *Server) showMe(w http.ResponseWriter, _ *http.Request, p custd.ApplicationPrincipal) error {
	return writeJSON(w, http.StatusOK, map[string]any{
		"subject": p.Subject, "organisationId": p.OrganisationID, "role": p.Role, "roles": p.Roles,
	})
}

func (s *Server) listTasks(w http.ResponseWriter, r *http.Request, p custd.ApplicationPrincipal) error {
	tasks, err := s.store.List(r.Context(), p.OrganisationID)
	if err != nil {
		return err
	}
	return writeJSON(w, http.StatusOK, map[string]any{"tasks": tasks})
}

func (s *Server) createTask(w http.ResponseWriter, r *http.Request, p custd.ApplicationPrincipal) error {
	patch, err := readTaskPatch(w, r)
	if err != nil {
		return err
	}
	if patch.Title == nil {
		return refuse(http.StatusBadRequest, "title_required")
	}
	now := time.Now().UTC().Truncate(time.Microsecond) // PostgreSQL keeps no more.
	task := Task{
		ID: "task-" + rand.Text(), OrganisationID: p.OrganisationID, Title: *patch.Title,
		CreatedBy: p.Subject, CreatedAt: now, UpdatedAt: now,
	}
	return writeTask(w, http.StatusCreated, task, s.store.CreateMissing(r.Context(), []Task{task}))
}

func (s *Server) changeTask(w http.ResponseWriter, r *http.Request, p custd.ApplicationPrincipal) error {
	patch, err := readTaskPatch(w, r)
	if err != nil {
		return err
	}
	id, err := taskID(r)
	if err != nil {
		return err
	}
	task, err := s.store.Update(r.Context(), p.OrganisationID, id, patch)
	return writeTask(w, http.StatusOK, task, err)
}

func (s *Server) toggleTask(w http.ResponseWriter, r *http.Request, p custd.ApplicationPrincipal) error {
	id, err := taskID(r)
	if err != nil {
		return err
	}
	task, err := s.store.ToggleComplete(r.Context(), p.OrganisationID, id)
	return writeTask(w, http.StatusOK, task, err)
}

func (s *Server) deleteTask(w http.ResponseWriter, r *http.Request, p custd.ApplicationPrincipal) error {
	id, err := taskID(r)
	if err != nil {
		return err
	}
	if err := s.store.Delete(r.Context(), p.OrganisationID, id); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

// sendReminder is for administrators: the email goes to any address they type.
func (s *Server) sendReminder(w http.ResponseWriter, r *http.Request, p custd.ApplicationPrincipal) error {
	task, err := s.findTask(r, p)
	if err != nil {
		return err
	}
	body, err := readJSON(w, r)
	if err != nil {
		return err
	}
	recipient, _ := body["recipientEmail"].(string)
	recipient = strings.TrimSpace(recipient)
	if recipient == "" {
		return refuse(http.StatusBadRequest, "recipient_email_required")
	}
	title := shortTitle(task.Title)
	sent, err := sendEmail(r.Context(), s.custd, custd.NotifyRequest{
		// Custd sends each source key once, so every reminder needs its own.
		SourceKey:      "task-reminder:" + task.ID + ":" + rand.Text(),
		EventKey:       "task.reminder",
		RecipientEmail: recipient,
		Title:          "Reminder: " + title,
		Body:           fmt.Sprintf("The task %q is waiting for you.", title),
	})
	if err != nil {
		return custdFailed("notify_failed", err)
	}
	return writeJSON(w, http.StatusAccepted, map[string]string{
		"status": sent.Status, "notificationId": sent.NotificationID,
	})
}

// shortTitle leaves room for "Reminder: " in the 255 bytes Custd allows for a title, and never splits a character.
func shortTitle(title string) string {
	return strings.ToValidUTF8(title[:min(len(title), 245)], "")
}

// sendEmail needs no template: Custd sends the title and body.
func sendEmail(ctx context.Context, client *custd.CustdClient, email custd.NotifyRequest) (*custd.NotifyResult, error) {
	// The address may belong to someone without an account, so it stands in for the person.
	email.RecipientSubject = email.RecipientEmail
	email.PreferredChannels = []string{"email"}
	sent, err := client.App.Inbox.Notify(ctx, email)
	if err == nil && sent.ChosenChannel != "email" {
		err = fmt.Errorf("the email was not sent: %s", sent.Status)
	}
	return sent, err
}

func (s *Server) findTask(r *http.Request, p custd.ApplicationPrincipal) (Task, error) {
	id, err := taskID(r)
	if err != nil {
		return Task{}, err
	}
	return s.store.Get(r.Context(), p.OrganisationID, id)
}

var validTaskID = regexp.MustCompile(`^[A-Za-z0-9_-]+$`)

func taskID(r *http.Request) (string, error) {
	id := r.PathValue("id")
	if !validTaskID.MatchString(id) {
		return "", errTaskNotFound
	}
	return id, nil
}

// readTaskPatch reads {"title", "completed"}; both may be left out.
func readTaskPatch(w http.ResponseWriter, r *http.Request) (TaskPatch, error) {
	body, err := readJSON(w, r)
	if err != nil {
		return TaskPatch{}, err
	}
	var patch TaskPatch
	if value, given := body["title"]; given {
		title, isText := value.(string)
		title = strings.TrimSpace(title)
		if !isText || strings.ContainsRune(title, 0) {
			return patch, refuse(http.StatusBadRequest, "invalid_title")
		}
		if title == "" {
			return patch, refuse(http.StatusBadRequest, "title_required")
		}
		patch.Title = &title
	}
	if value, given := body["completed"]; given {
		completed, isBool := value.(bool)
		if !isBool {
			return patch, refuse(http.StatusBadRequest, "invalid_completed")
		}
		patch.Completed = &completed
	}
	return patch, nil
}

func readJSON(w http.ResponseWriter, r *http.Request) (map[string]any, error) {
	raw, err := readBody(w, r, maxJSONBytes)
	if err != nil {
		return nil, err
	}
	var body map[string]any
	if err := json.Unmarshal(raw, &body); err != nil || body == nil {
		return nil, refuse(http.StatusBadRequest, "invalid_json")
	}
	return body, nil
}

func readBody(w http.ResponseWriter, r *http.Request, limit int64) ([]byte, error) {
	if r.ContentLength > limit {
		return nil, refuseTooLarge(r, limit)
	}
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, limit))
	if tooLarge := (*http.MaxBytesError)(nil); errors.As(err, &tooLarge) {
		return nil, refuseTooLarge(r, limit)
	}
	if err != nil {
		return nil, refuse(http.StatusBadRequest, "incomplete_body")
	}
	return body, nil
}

// refuseTooLarge first takes some of the body it refuses: a client that is still sending when the
// connection closes loses the answer.
func refuseTooLarge(r *http.Request, limit int64) error {
	if _, err := io.CopyN(io.Discard, r.Body, limit*2); err != nil && !errors.Is(err, io.EOF) {
		return refuse(http.StatusBadRequest, "incomplete_body")
	}
	return refuse(http.StatusRequestEntityTooLarge, "payload_too_large")
}

// refusal is an error the web app should see. cause is only logged.
type refusal struct {
	status int
	code   string
	cause  error
}

func (e *refusal) Error() string { return fmt.Sprintf("%s: %v", e.code, e.cause) }

func refuse(status int, code string) error { return &refusal{status: status, code: code} }

func custdFailed(code string, cause error) error {
	return &refusal{status: http.StatusBadGateway, code: code, cause: cause}
}

func writeError(w http.ResponseWriter, r *http.Request, err error) {
	var reply *refusal
	switch {
	case errors.As(err, &reply):
	case errors.Is(err, errTaskNotFound):
		reply = &refusal{status: http.StatusNotFound, code: "not_found"}
	default:
		reply = &refusal{status: http.StatusInternalServerError, code: "internal_error"}
	}
	if reply.status >= http.StatusInternalServerError {
		log.Printf("%s %s: %v", r.Method, r.URL.EscapedPath(), err)
	}
	if err := writeJSON(w, reply.status, map[string]string{"error": reply.code}); err != nil {
		log.Printf("write the error reply: %v", err)
	}
}

func writeTask(w http.ResponseWriter, status int, task Task, err error) error {
	if err != nil {
		return err
	}
	return writeJSON(w, status, map[string]Task{"task": task})
}

func writeJSON(w http.ResponseWriter, status int, payload any) error {
	body, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if _, err := w.Write(body); err != nil {
		log.Printf("the client left before its reply: %v", err)
	}
	return nil
}
