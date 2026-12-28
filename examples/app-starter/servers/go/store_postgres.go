package main

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	_ "github.com/jackc/pgx/v5/stdlib"
)

// PostgresTaskStore keeps tasks in PostgreSQL. DATABASE_URL carries the TLS settings.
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
		return nil, errors.Join(fmt.Errorf("connect to postgres: %w", err), db.Close())
	}
	return &PostgresTaskStore{db: db}, nil
}

func (s *PostgresTaskStore) Close() error { return s.db.Close() }

func (s *PostgresTaskStore) StorageName() string { return "postgres" }

const taskColumns = `id, organisation_id, title, completed,
	COALESCE(attachment_file_id, ''), COALESCE(attachment_filename, ''),
	created_by, created_at, updated_at`

// scanTask reads one row of taskColumns.
func scanTask(scanner interface{ Scan(dest ...any) error }) (Task, error) {
	var t Task
	err := scanner.Scan(
		&t.ID, &t.OrganisationID, &t.Title, &t.Completed,
		&t.AttachmentFileID, &t.AttachmentFilename,
		&t.CreatedBy, &t.CreatedAt, &t.UpdatedAt,
	)
	if errors.Is(err, sql.ErrNoRows) {
		return Task{}, errTaskNotFound
	}
	t.CreatedAt, t.UpdatedAt = t.CreatedAt.UTC(), t.UpdatedAt.UTC()
	return t, err
}

func (s *PostgresTaskStore) List(ctx context.Context, orgID string) ([]Task, error) {
	rows, err := s.db.QueryContext(ctx, `
		SELECT `+taskColumns+`
		FROM tasks WHERE organisation_id = $1 ORDER BY created_at DESC`, orgID)
	if err != nil {
		return nil, err
	}
	defer cleanUp(rows.Close)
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
	defer cleanUp(rows.Close)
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

func (s *PostgresTaskStore) CreateMissing(ctx context.Context, tasks []Task) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer cleanUp(tx.Rollback)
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
	return scanTask(s.db.QueryRowContext(ctx, `
		UPDATE tasks
		SET title = COALESCE($3, title),
		    completed = COALESCE($4, completed),
		    updated_at = $5
		WHERE id = $1 AND organisation_id = $2
		RETURNING `+taskColumns,
		taskID, orgID, patch.Title, patch.Completed, time.Now().UTC()))
}

func (s *PostgresTaskStore) ToggleComplete(ctx context.Context, orgID, taskID string) (Task, error) {
	return scanTask(s.db.QueryRowContext(ctx, `
		UPDATE tasks SET completed = NOT completed, updated_at = $3
		WHERE id = $1 AND organisation_id = $2
		RETURNING `+taskColumns,
		taskID, orgID, time.Now().UTC()))
}

func (s *PostgresTaskStore) SetAttachment(ctx context.Context, orgID, taskID, fileID, filename string) (Task, error) {
	return scanTask(s.db.QueryRowContext(ctx, `
		UPDATE tasks SET attachment_file_id = $3, attachment_filename = $4, updated_at = $5
		WHERE id = $1 AND organisation_id = $2
		RETURNING `+taskColumns,
		taskID, orgID, fileID, filename, time.Now().UTC()))
}

func (s *PostgresTaskStore) Get(ctx context.Context, orgID, taskID string) (Task, error) {
	return scanTask(s.db.QueryRowContext(ctx, `
		SELECT `+taskColumns+`
		FROM tasks WHERE id = $1 AND organisation_id = $2`, taskID, orgID))
}

func (s *PostgresTaskStore) Delete(ctx context.Context, orgID, taskID string) error {
	res, err := s.db.ExecContext(ctx, `DELETE FROM tasks WHERE id = $1 AND organisation_id = $2`, taskID, orgID)
	if err != nil {
		return err
	}
	deleted, err := res.RowsAffected()
	if err == nil && deleted == 0 {
		return errTaskNotFound
	}
	return err
}
