package main

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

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
	var created Task
	if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
		t.Fatal(err)
	}

	// 2. Upload an attachment via Custd Files and get a download grant.
	upReq := httptest.NewRequest(http.MethodPost, "/api/tasks/"+created.ID+"/attachment", bytes.NewReader([]byte("checklist")))
	upReq.Header.Set("Authorization", "Bearer "+adminOrgA)
	upReq.Header.Set("Content-Type", "text/plain")
	upReq.Header.Set("X-Filename", "checklist.txt")
	upRec := httptest.NewRecorder()
	handler.ServeHTTP(upRec, upReq)
	if upRec.Code != http.StatusOK {
		t.Fatalf("upload status = %d body=%s", upRec.Code, upRec.Body.String())
	}

	// 3. Trigger email notification as administrator.
	notifyReq := httptest.NewRequest(http.MethodPost, "/api/tasks/"+created.ID+"/notify", strings.NewReader(`{"recipientEmail":"ops@alpha.test"}`))
	notifyReq.Header.Set("Authorization", "Bearer "+adminOrgA)
	notifyRec := httptest.NewRecorder()
	handler.ServeHTTP(notifyRec, notifyReq)
	if notifyRec.Code != http.StatusAccepted {
		t.Fatalf("notify status = %d body=%s", notifyRec.Code, notifyRec.Body.String())
	}
	if len(fake.SentNotifications()) != 1 {
		t.Fatalf("sent notifications = %d, want 1", len(fake.SentNotifications()))
	}

	// 4. Org-beta member cannot see org-alpha tasks or call admin notify.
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
