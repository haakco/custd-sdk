package main

import (
	"context"
	"sort"
	"strings"
	"sync"
	"time"
)

// MemoryTaskStore is for tests and a first look without PostgreSQL. It forgets everything on exit.
type MemoryTaskStore struct {
	mu    sync.Mutex
	tasks map[string]Task
}

func NewMemoryTaskStore() *MemoryTaskStore {
	return &MemoryTaskStore{tasks: map[string]Task{}}
}

func (m *MemoryTaskStore) Close() error { return nil }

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
	return m.change(orgID, taskID, func(t *Task) {
		if patch.Title != nil {
			t.Title = *patch.Title
		}
		if patch.Completed != nil {
			t.Completed = *patch.Completed
		}
	})
}

func (m *MemoryTaskStore) ToggleComplete(_ context.Context, orgID, taskID string) (Task, error) {
	return m.change(orgID, taskID, func(t *Task) { t.Completed = !t.Completed })
}

func (m *MemoryTaskStore) SetAttachment(_ context.Context, orgID, taskID, fileID, filename string) (Task, error) {
	return m.change(orgID, taskID, func(t *Task) { t.AttachmentFileID, t.AttachmentFilename = fileID, filename })
}

func (m *MemoryTaskStore) change(orgID, taskID string, apply func(*Task)) (Task, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	t, ok := m.tasks[taskID]
	if !ok || t.OrganisationID != orgID {
		return Task{}, errTaskNotFound
	}
	apply(&t)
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
