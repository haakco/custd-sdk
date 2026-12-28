package main

import (
	"context"
	"errors"
	"time"
)

var errTaskNotFound = errors.New("task not found")

// Task is one organisation-scoped task.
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

// TaskPatch holds the changes to one task. A nil field stays as it is.
type TaskPatch struct {
	Title     *string
	Completed *bool
}

// OrgDigest summarizes open and completed tasks for one organisation.
type OrgDigest struct {
	OrganisationID string `json:"organisationId"`
	OpenCount      int    `json:"openCount"`
	CompletedCount int    `json:"completedCount"`
	TotalCount     int    `json:"totalCount"`
}

// TaskStore persists tasks strictly scoped by organisation_id.
type TaskStore interface {
	StorageName() string
	Close() error
	List(ctx context.Context, orgID string) ([]Task, error)
	SummarizeByOrganisation(ctx context.Context) ([]OrgDigest, error)
	// CreateMissing stores the tasks whose ID is not stored yet, so a repeated import changes nothing.
	CreateMissing(ctx context.Context, tasks []Task) error
	DeleteImported(ctx context.Context, orgID, importID string) error
	Update(ctx context.Context, orgID, taskID string, patch TaskPatch) (Task, error)
	ToggleComplete(ctx context.Context, orgID, taskID string) (Task, error)
	SetAttachment(ctx context.Context, orgID, taskID, fileID, filename string) (Task, error)
	Get(ctx context.Context, orgID, taskID string) (Task, error)
	Delete(ctx context.Context, orgID, taskID string) error
}

// importedTaskPrefix starts the ID of every task from one import. The row number completes it, so each row
// becomes at most one task however often the import is handed over.
func importedTaskPrefix(importID string) string { return "task-import-" + importID + "-" }
