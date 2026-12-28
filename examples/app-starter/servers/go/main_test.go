package main

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/haakco/custd-sdk-go/v3/custdtest"
)

func TestTasksLifecycleOrgIsolationFilesAndEmail(t *testing.T) {
	fake := custdtest.NewFakeCustd()
	client := fake.Client()
	t.Cleanup(func() { _ = client.Close(context.Background()) })

	srv, err := NewServer(client, NewMemoryTaskStore())
	if err != nil {
		t.Fatalf("NewServer: %v", err)
	}
	handler := srv.Handler()

	// 0. Health check reports storage backend.
	healthRec := httptest.NewRecorder()
	handler.ServeHTTP(healthRec, httptest.NewRequest(http.MethodGet, "/healthz", nil))
	if healthRec.Code != http.StatusOK {
		t.Fatalf("healthz status = %d body=%s", healthRec.Code, healthRec.Body.String())
	}
	var health struct {
		OK      bool   `json:"ok"`
		Storage string `json:"storage"`
	}
	if err := json.Unmarshal(healthRec.Body.Bytes(), &health); err != nil {
		t.Fatal(err)
	}
	if !health.OK || health.Storage != "memory" {
		t.Fatalf("healthz = %+v, want ok=true storage=memory", health)
	}

	adminOrgA, err := fake.MintToken(custdtest.FakePrincipal{
		Subject:        "user-alpha-admin",
		OrganisationID: "org-alpha",
		Role:           "administrator",
		Roles:          []string{"administrator"},
	})
	if err != nil {
		t.Fatal(err)
	}
	memberOrgB, err := fake.MintToken(custdtest.FakePrincipal{
		Subject:        "user-beta-member",
		OrganisationID: "org-beta",
		Role:           "member",
		Roles:          []string{"member"},
	})
	if err != nil {
		t.Fatal(err)
	}

	// 1. Create a task in org-alpha.
	req := httptest.NewRequest(http.MethodPost, "/api/tasks", strings.NewReader(`{"title":"Ship starter"}`))
	req.Header.Set("Authorization", "Bearer "+adminOrgA)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("create status = %d body=%s", rec.Code, rec.Body.String())
	}
	var createdResp struct{ Task Task `json:"task"` }
	if err := json.Unmarshal(rec.Body.Bytes(), &createdResp); err != nil {
		t.Fatal(err)
	}
	created := createdResp.Task
	if created.ID == "" || created.OrganisationID != "org-alpha" {
		t.Fatalf("unexpected created task: %+v", created)
	}

	// 2. Patch task in org-alpha, verify org-beta gets 404.
	patchReq := httptest.NewRequest(http.MethodPatch, "/api/tasks/"+created.ID, strings.NewReader(`{"completed":true,"title":"Ship real starter"}`))
	patchReq.Header.Set("Authorization", "Bearer "+adminOrgA)
	patchRec := httptest.NewRecorder()
	handler.ServeHTTP(patchRec, patchReq)
	if patchRec.Code != http.StatusOK {
		t.Fatalf("patch status = %d body=%s", patchRec.Code, patchRec.Body.String())
	}
	var patchedResp struct{ Task Task `json:"task"` }
	if err := json.Unmarshal(patchRec.Body.Bytes(), &patchedResp); err != nil {
		t.Fatal(err)
	}
	if !patchedResp.Task.Completed || patchedResp.Task.Title != "Ship real starter" {
		t.Fatalf("patched task = %+v", patchedResp.Task)
	}

	crossPatch := httptest.NewRequest(http.MethodPatch, "/api/tasks/"+created.ID, strings.NewReader(`{"completed":false}`))
	crossPatch.Header.Set("Authorization", "Bearer "+memberOrgB)
	crossPatchRec := httptest.NewRecorder()
	handler.ServeHTTP(crossPatchRec, crossPatch)
	if crossPatchRec.Code != http.StatusNotFound {
		t.Fatalf("cross-org patch status = %d, want 404", crossPatchRec.Code)
	}

	// 3. Upload a JSON base64 attachment via Custd Files and get a download grant.
	attBody, _ := json.Marshal(map[string]string{
		"filename":      "checklist.txt",
		"contentType":   "text/plain",
		"contentBase64": base64.StdEncoding.EncodeToString([]byte("checklist")),
	})
	upReq := httptest.NewRequest(http.MethodPost, "/api/tasks/"+created.ID+"/attachment", strings.NewReader(string(attBody)))
	upReq.Header.Set("Authorization", "Bearer "+adminOrgA)
	upReq.Header.Set("Content-Type", "application/json")
	upRec := httptest.NewRecorder()
	handler.ServeHTTP(upRec, upReq)
	if upRec.Code != http.StatusOK {
		t.Fatalf("upload status = %d body=%s", upRec.Code, upRec.Body.String())
	}
	var attachedResp struct{ Task Task `json:"task"` }
	if err := json.Unmarshal(upRec.Body.Bytes(), &attachedResp); err != nil {
		t.Fatal(err)
	}
	if attachedResp.Task.AttachmentFileID == "" || attachedResp.Task.AttachmentFilename != "checklist.txt" {
		t.Fatalf("unexpected attached task: %+v", attachedResp.Task)
	}

	// 4. Send a reminder via POST /api/tasks/{id}/remind.
	remindReq := httptest.NewRequest(http.MethodPost, "/api/tasks/"+created.ID+"/remind", strings.NewReader(`{"recipientEmail":"ops@alpha.test"}`))
	remindReq.Header.Set("Authorization", "Bearer "+adminOrgA)
	remindRec := httptest.NewRecorder()
	handler.ServeHTTP(remindRec, remindReq)
	if remindRec.Code != http.StatusOK {
		t.Fatalf("remind status = %d body=%s", remindRec.Code, remindRec.Body.String())
	}
	var remindResp struct{ NotificationID string `json:"notificationId"` }
	if err := json.Unmarshal(remindRec.Body.Bytes(), &remindResp); err != nil {
		t.Fatal(err)
	}
	if remindResp.NotificationID == "" {
		t.Fatalf("expected non-empty notificationId, got %+v", remindResp)
	}

	// 5. Org-beta member cannot see org-alpha tasks or call admin notify.
	listB := httptest.NewRequest(http.MethodGet, "/api/tasks", nil)
	listB.Header.Set("Authorization", "Bearer "+memberOrgB)
	listBRec := httptest.NewRecorder()
	handler.ServeHTTP(listBRec, listB)
	var listResp struct{ Tasks []Task `json:"tasks"` }
	if err := json.Unmarshal(listBRec.Body.Bytes(), &listResp); err != nil {
		t.Fatal(err)
	}
	if len(listResp.Tasks) != 0 {
		t.Fatalf("org-beta saw %d tasks from org-alpha", len(listResp.Tasks))
	}

	forbiddenNotify := httptest.NewRequest(http.MethodPost, "/api/tasks/"+created.ID+"/notify", strings.NewReader(`{"recipientEmail":"ops@beta.test"}`))
	forbiddenNotify.Header.Set("Authorization", "Bearer "+memberOrgB)
	forbiddenRec := httptest.NewRecorder()
	handler.ServeHTTP(forbiddenRec, forbiddenNotify)
	if forbiddenRec.Code != http.StatusForbidden {
		t.Fatalf("member notify status = %d, want 403", forbiddenRec.Code)
	}
}

func TestImportedRowsBecomeTasksOnceAndUndoRemovesThem(t *testing.T) {
	fake := custdtest.NewFakeCustd()
	client := fake.Client()
	t.Cleanup(func() { _ = client.Close(context.Background()) })
	srv, err := NewServer(client, NewMemoryTaskStore())
	if err != nil {
		t.Fatal(err)
	}
	token, err := fake.MintToken(custdtest.FakePrincipal{Subject: "user-alpha", OrganisationID: "org-alpha", Role: "member"})
	if err != nil {
		t.Fatal(err)
	}
	call := func(method, path, body string, into any) {
		t.Helper()
		req := httptest.NewRequest(method, path, strings.NewReader(body))
		req.Header.Set("Authorization", "Bearer "+token)
		rec := httptest.NewRecorder()
		srv.Handler().ServeHTTP(rec, req)
		if rec.Code >= http.StatusBadRequest {
			t.Fatalf("%s %s = %d %s", method, path, rec.Code, rec.Body)
		}
		if err := json.Unmarshal(rec.Body.Bytes(), into); err != nil {
			t.Fatal(err)
		}
	}
	tasks := func() []Task {
		t.Helper()
		var list struct{ Tasks []Task `json:"tasks"` }
		call(http.MethodGet, "/api/tasks", "", &list)
		return list.Tasks
	}

	var created, ignored struct{ ImportID string `json:"importId"` }
	call(http.MethodPost, "/api/custd/csv-imports", `{"filename":"t.csv","csvContent":"title\nPack boxes\nCall the bank\n"}`, &created)
	commit := "/api/custd/csv-imports/" + created.ImportID + "/commit"
	call(http.MethodPost, commit, `{"skipInvalid":true}`, &ignored)
	call(http.MethodPost, commit, `{"skipInvalid":true}`, &ignored)
	if got := tasks(); len(got) != 2 || got[0].CreatedBy != "user-alpha" || got[0].OrganisationID != "org-alpha" {
		t.Fatalf("tasks after a repeated commit = %+v, want the 2 rows once", got)
	}
	call(http.MethodPost, "/api/custd/csv-imports/"+created.ImportID+"/undo", "", &ignored)
	if got := tasks(); len(got) != 0 {
		t.Fatalf("tasks after undo = %+v, want none", got)
	}
}

func TestJSONBodyLimitReturns413(t *testing.T) {
	fake := custdtest.NewFakeCustd()
	client := fake.Client()
	t.Cleanup(func() { _ = client.Close(context.Background()) })

	srv, err := NewServer(client, NewMemoryTaskStore())
	if err != nil {
		t.Fatalf("NewServer: %v", err)
	}
	handler := srv.Handler()
	adminToken, err := fake.MintToken(custdtest.FakePrincipal{
		Subject:        "user-alpha-admin",
		OrganisationID: "org-alpha",
		Role:           "administrator",
		Roles:          []string{"administrator"},
	})
	if err != nil {
		t.Fatal(err)
	}

	seedReq := httptest.NewRequest(http.MethodPost, "/api/tasks", strings.NewReader(`{"title":"Seed"}`))
	seedReq.Header.Set("Authorization", "Bearer "+adminToken)
	seedRec := httptest.NewRecorder()
	handler.ServeHTTP(seedRec, seedReq)
	if seedRec.Code != http.StatusCreated {
		t.Fatalf("seed create status = %d body=%s", seedRec.Code, seedRec.Body.String())
	}
	var seeded struct{ Task Task `json:"task"` }
	if err := json.Unmarshal(seedRec.Body.Bytes(), &seeded); err != nil {
		t.Fatal(err)
	}

	oversizeTitle := `{"title":"` + strings.Repeat("a", (1<<20)+64) + `"}`
	oversizeEmail := `{"recipientEmail":"` + strings.Repeat("a", (1<<20)+64) + `@example.com"}`

	cases := []struct {
		name   string
		method string
		path   string
		body   string
	}{
		{name: "create", method: http.MethodPost, path: "/api/tasks", body: oversizeTitle},
		{name: "patch", method: http.MethodPatch, path: "/api/tasks/" + seeded.Task.ID, body: oversizeTitle},
		{name: "remind", method: http.MethodPost, path: "/api/tasks/" + seeded.Task.ID + "/remind", body: oversizeEmail},
		{name: "notify", method: http.MethodPost, path: "/api/tasks/" + seeded.Task.ID + "/notify", body: oversizeEmail},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest(tc.method, tc.path, strings.NewReader(tc.body))
			req.Header.Set("Authorization", "Bearer "+adminToken)
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, req)
			if rec.Code != http.StatusRequestEntityTooLarge {
				t.Fatalf("%s oversize status = %d, want 413 (body=%s)", tc.name, rec.Code, rec.Body.String())
			}
		})
	}
}

type stubErrorStore struct {
	*MemoryTaskStore
	getErr           error
	setAttachmentErr error
}

func (s *stubErrorStore) Get(ctx context.Context, orgID, taskID string) (Task, error) {
	if s.getErr != nil {
		return Task{}, s.getErr
	}
	return s.MemoryTaskStore.Get(ctx, orgID, taskID)
}

func (s *stubErrorStore) SetAttachment(ctx context.Context, orgID, taskID, fileID, filename string) (Task, error) {
	if s.setAttachmentErr != nil {
		return Task{}, s.setAttachmentErr
	}
	return s.MemoryTaskStore.SetAttachment(ctx, orgID, taskID, fileID, filename)
}

func TestAttachmentLimitsAndErrorBranches(t *testing.T) {
	fake := custdtest.NewFakeCustd()
	client := fake.Client()
	t.Cleanup(func() { _ = client.Close(context.Background()) })

	baseStore := NewMemoryTaskStore()
	store := &stubErrorStore{MemoryTaskStore: baseStore}
	srv, err := NewServer(client, store)
	if err != nil {
		t.Fatalf("NewServer: %v", err)
	}
	handler := srv.Handler()
	token, err := fake.MintToken(custdtest.FakePrincipal{
		Subject:        "user-alpha",
		OrganisationID: "org-alpha",
		Role:           "administrator",
		Roles:          []string{"administrator"},
	})
	if err != nil {
		t.Fatal(err)
	}

	now := time.Now().UTC()
	task, err := baseStore.Create(context.Background(), Task{
		ID:             "task-attach-1",
		OrganisationID: "org-alpha",
		Title:          "Attach file",
		CreatedBy:      "user-alpha",
		CreatedAt:      now,
		UpdatedAt:      now,
	})
	if err != nil {
		t.Fatal(err)
	}

	// 1. Raw attachment > 10 MiB returns 413 (never silently truncates).
	oversizeRaw := bytes.Repeat([]byte("a"), maxAttachmentBytes+64)
	rawReq := httptest.NewRequest(http.MethodPost, "/api/tasks/"+task.ID+"/attachment", bytes.NewReader(oversizeRaw))
	rawReq.Header.Set("Authorization", "Bearer "+token)
	rawReq.Header.Set("Content-Type", "application/octet-stream")
	rawReq.Header.Set("X-Filename", "huge.bin")
	rawRec := httptest.NewRecorder()
	handler.ServeHTTP(rawRec, rawReq)
	if rawRec.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("oversize raw attachment status = %d, want 413 (body=%s)", rawRec.Code, rawRec.Body.String())
	}

	// 2. JSON base64 attachment decoding to > 10 MiB returns 413.
	oversizeJSON, _ := json.Marshal(map[string]string{
		"filename":      "huge.bin",
		"contentType":   "application/octet-stream",
		"contentBase64": base64.StdEncoding.EncodeToString(bytes.Repeat([]byte("b"), maxAttachmentBytes+3)),
	})
	jsonReq := httptest.NewRequest(http.MethodPost, "/api/tasks/"+task.ID+"/attachment", bytes.NewReader(oversizeJSON))
	jsonReq.Header.Set("Authorization", "Bearer "+token)
	jsonReq.Header.Set("Content-Type", "application/json")
	jsonRec := httptest.NewRecorder()
	handler.ServeHTTP(jsonRec, jsonReq)
	if jsonRec.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("oversize base64 attachment status = %d, want 413 (body=%s)", jsonRec.Code, jsonRec.Body.String())
	}

	// 3. Concurrent delete between Get and SetAttachment returns 404.
	store.setAttachmentErr = errTaskNotFound
	concurrentReq := httptest.NewRequest(http.MethodPost, "/api/tasks/"+task.ID+"/attachment", strings.NewReader("hello"))
	concurrentReq.Header.Set("Authorization", "Bearer "+token)
	concurrentReq.Header.Set("Content-Type", "text/plain")
	concurrentReq.Header.Set("X-Filename", "hello.txt")
	concurrentRec := httptest.NewRecorder()
	handler.ServeHTTP(concurrentRec, concurrentReq)
	store.setAttachmentErr = nil
	if concurrentRec.Code != http.StatusNotFound {
		t.Fatalf("concurrent delete SetAttachment status = %d, want 404 (body=%s)", concurrentRec.Code, concurrentRec.Body.String())
	}

	// 4. Non-not-found store error in handleDownloadAttachment returns 500 (not 404).
	store.getErr = errors.New("database unavailable")
	dlReq := httptest.NewRequest(http.MethodGet, "/api/tasks/"+task.ID+"/attachment", nil)
	dlReq.Header.Set("Authorization", "Bearer "+token)
	dlRec := httptest.NewRecorder()
	handler.ServeHTTP(dlRec, dlReq)
	store.getErr = nil
	if dlRec.Code != http.StatusInternalServerError {
		t.Fatalf("download store error status = %d, want 500 (body=%s)", dlRec.Code, dlRec.Body.String())
	}
}

func TestRunDailyDigest(t *testing.T) {
	fake := custdtest.NewFakeCustd()
	client := fake.Client()
	t.Cleanup(func() { _ = client.Close(context.Background()) })

	store := NewMemoryTaskStore()
	now := time.Now().UTC()
	for _, item := range []Task{
		{ID: "t1", OrganisationID: "org-alpha", Title: "Open A1", Completed: false, CreatedBy: "u1", CreatedAt: now, UpdatedAt: now},
		{ID: "t2", OrganisationID: "org-alpha", Title: "Open A2", Completed: false, CreatedBy: "u1", CreatedAt: now, UpdatedAt: now},
		{ID: "t3", OrganisationID: "org-alpha", Title: "Done A3", Completed: true, CreatedBy: "u1", CreatedAt: now, UpdatedAt: now},
		{ID: "t4", OrganisationID: "org-beta", Title: "Open B1", Completed: false, CreatedBy: "u2", CreatedAt: now, UpdatedAt: now},
	} {
		if _, err := store.Create(context.Background(), item); err != nil {
			t.Fatal(err)
		}
	}

	report, err := RunDailyDigest(context.Background(), store, nil, "")
	if err != nil {
		t.Fatalf("RunDailyDigest (no client): %v", err)
	}
	if report.Event != "daily_digest" || report.Storage != "memory" || report.TotalTasks != 4 || report.OpenTasks != 3 || report.CompletedTasks != 1 || report.Notified != 0 {
		t.Fatalf("unexpected digest report: %+v", report)
	}
	if len(report.Organisations) != 2 || report.Organisations[0].OrganisationID != "org-alpha" || report.Organisations[0].OpenCount != 2 || report.Organisations[1].OrganisationID != "org-beta" || report.Organisations[1].OpenCount != 1 {
		t.Fatalf("unexpected org digests: %+v", report.Organisations)
	}

	notifiedReport, err := RunDailyDigest(context.Background(), store, client, "ops@alpha.test")
	if err != nil {
		t.Fatalf("RunDailyDigest (with client): %v", err)
	}
	if notifiedReport.Notified != 1 {
		t.Fatalf("notified = %d, want 1", notifiedReport.Notified)
	}
}

func TestPostgresTaskStoreIntegration(t *testing.T) {
	dsn := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if dsn == "" {
		t.Skip("set TEST_DATABASE_URL to run Postgres integration test")
	}

	ctx := context.Background()
	store, err := NewPostgresTaskStore(ctx, dsn)
	if err != nil {
		t.Fatalf("NewPostgresTaskStore: %v", err)
	}
	t.Cleanup(func() { _ = store.Close() })

	migrationSQL, err := os.ReadFile(filepath.Join("..", "..", "migrations", "001_tasks.sql"))
	if err != nil {
		t.Fatalf("read migration: %v", err)
	}
	if _, err := store.db.ExecContext(ctx, string(migrationSQL)); err != nil {
		t.Fatalf("apply migration: %v", err)
	}

	now := time.Now().UTC().Truncate(time.Microsecond)
	taskID := newTaskID()
	t.Cleanup(func() { _ = store.Delete(ctx, "org-pg-alpha", taskID) })

	created, err := store.Create(ctx, Task{
		ID:             taskID,
		OrganisationID: "org-pg-alpha",
		Title:          "Persist in Postgres",
		Completed:      false,
		CreatedBy:      "user-pg-1",
		CreatedAt:      now,
		UpdatedAt:      now,
	})
	if err != nil {
		t.Fatalf("Create: %v", err)
	}
	if created.ID != taskID || created.Title != "Persist in Postgres" {
		t.Fatalf("unexpected created: %+v", created)
	}

	newTitle := "Updated in Postgres"
	completed := true
	updated, err := store.Update(ctx, "org-pg-alpha", taskID, TaskPatch{Title: &newTitle, Completed: &completed})
	if err != nil {
		t.Fatalf("Update: %v", err)
	}
	if !updated.Completed || updated.Title != newTitle {
		t.Fatalf("unexpected updated: %+v", updated)
	}

	attached, err := store.SetAttachment(ctx, "org-pg-alpha", taskID, "file-123", "report.pdf")
	if err != nil {
		t.Fatalf("SetAttachment: %v", err)
	}
	if attached.AttachmentFileID != "file-123" || attached.AttachmentFilename != "report.pdf" {
		t.Fatalf("unexpected attached: %+v", attached)
	}

	if _, err := store.Get(ctx, "org-pg-beta", taskID); !errors.Is(err, errTaskNotFound) {
		t.Fatalf("cross-org Get err = %v, want errTaskNotFound", err)
	}
	if _, err := store.Update(ctx, "org-pg-beta", taskID, TaskPatch{Completed: &completed}); !errors.Is(err, errTaskNotFound) {
		t.Fatalf("cross-org Update err = %v, want errTaskNotFound", err)
	}

	list, err := store.List(ctx, "org-pg-alpha")
	if err != nil {
		t.Fatalf("List: %v", err)
	}
	found := false
	for _, item := range list {
		if item.ID == taskID {
			found = true
		}
	}
	if !found {
		t.Fatalf("created task %s missing from List", taskID)
	}

	imported := Task{
		ID: importedTaskPrefix("pg-go") + "1", OrganisationID: "org-pg-alpha", Title: "Imported",
		CreatedBy: "user-pg-1", CreatedAt: now, UpdatedAt: now,
	}
	for range 2 {
		if err := store.CreateMissing(ctx, []Task{imported}); err != nil {
			t.Fatalf("CreateMissing: %v", err)
		}
	}
	if err := store.DeleteImported(ctx, "org-pg-beta", "pg-go"); err != nil {
		t.Fatalf("cross-org DeleteImported: %v", err)
	}
	if _, err := store.Get(ctx, "org-pg-alpha", imported.ID); err != nil {
		t.Fatalf("imported task after another organisation's undo: %v", err)
	}
	if err := store.DeleteImported(ctx, "org-pg-alpha", "pg-go"); err != nil {
		t.Fatalf("DeleteImported: %v", err)
	}
	if _, err := store.Get(ctx, "org-pg-alpha", imported.ID); !errors.Is(err, errTaskNotFound) {
		t.Fatalf("imported task after undo: err = %v, want errTaskNotFound", err)
	}
}
