package main

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/haakco/custd-sdk-go/v3/custdtest"
)

// app is the server with a fake Custd and the memory store, so these tests need no network and no database.
func app(t *testing.T) (http.Handler, *custdtest.FakeCustd) {
	t.Helper()
	fake := custdtest.NewFakeCustd()
	client := fake.Client()
	t.Cleanup(func() {
		if err := client.Close(context.Background()); err != nil {
			t.Error(err)
		}
	})
	handler, err := NewHandler(client, NewMemoryTaskStore())
	if err != nil {
		t.Fatal(err)
	}
	return handler, fake
}

func request(t *testing.T, app http.Handler, token, method, path, body string) *httptest.ResponseRecorder {
	t.Helper()
	r := httptest.NewRequestWithContext(t.Context(), method, path, strings.NewReader(body))
	r.Header.Set("Authorization", "Bearer "+token)
	w := httptest.NewRecorder()
	app.ServeHTTP(w, r)
	return w
}

func signIn(t *testing.T, fake *custdtest.FakeCustd, organisation, role string) string {
	t.Helper()
	token, err := fake.MintToken(custdtest.FakePrincipal{
		Subject: "user-1", OrganisationID: organisation, Role: role, Roles: []string{role},
	})
	if err != nil {
		t.Fatal(err)
	}
	return token
}

func TestTasksBelongToOneOrganisation(t *testing.T) {
	app, fake := app(t)
	alpha, beta := signIn(t, fake, "org-alpha", "member"), signIn(t, fake, "org-beta", "member")

	created := request(t, app, alpha, "POST", "/api/tasks", `{"title":"Ship it"}`)
	if created.Code != http.StatusCreated {
		t.Fatalf("create: %d %s", created.Code, created.Body)
	}
	if list := request(t, app, alpha, "GET", "/api/tasks", ""); !strings.Contains(list.Body.String(), "Ship it") {
		t.Errorf("own list: %s", list.Body)
	}
	if list := request(t, app, beta, "GET", "/api/tasks", ""); list.Body.String() != `{"tasks":[]}` {
		t.Errorf("other organisation's list: %s", list.Body)
	}
}

func TestRefusals(t *testing.T) {
	app, fake := app(t)
	member := signIn(t, fake, "org-alpha", "member")
	for _, test := range []struct {
		name, token, method, path, body string
		status                          int
	}{
		{"no sign-in", "", "GET", "/api/tasks", "", http.StatusUnauthorized},
		{"unknown path", member, "GET", "/api/unknown", "", http.StatusNotFound},
		{"blank title", member, "POST", "/api/tasks", `{"title":" "}`, http.StatusBadRequest},
		{"not an object", member, "POST", "/api/tasks", `[]`, http.StatusBadRequest},
		{"member deletes", member, "DELETE", "/api/tasks/task-1", "", http.StatusForbidden},
	} {
		t.Run(test.name, func(t *testing.T) {
			if got := request(t, app, test.token, test.method, test.path, test.body); got.Code != test.status {
				t.Errorf("got %d %s, want %d", got.Code, got.Body, test.status)
			}
		})
	}
}

func TestDailyDigestCountsTasks(t *testing.T) {
	store := NewMemoryTaskStore()
	tasks := []Task{
		{ID: "task-1", OrganisationID: "org-alpha"},
		{ID: "task-2", OrganisationID: "org-alpha", Completed: true},
	}
	if err := store.CreateMissing(t.Context(), tasks); err != nil {
		t.Fatal(err)
	}
	report, err := RunDailyDigest(t.Context(), store, nil, "")
	if err != nil {
		t.Fatal(err)
	}
	if report.TotalTasks != 2 || report.OpenTasks != 1 || report.CompletedTasks != 1 || report.Notified != 0 {
		t.Errorf("report: %+v", report)
	}
}
