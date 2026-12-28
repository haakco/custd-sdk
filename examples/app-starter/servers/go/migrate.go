package main

import (
	"context"
	"database/sql"
	"embed"
	"fmt"
	"io/fs"
	"time"
)

// The SQL is part of the binary, so a release needs no other file and no psql.
//
//go:embed migrations/*.sql
var migrationFiles embed.FS

// Any number works, as long as every release of this app uses the same one.
const migrationLock = 7226321

// Migrate applies the files in migrations/ that this database has not had yet, in name order. It is one
// transaction: all of them apply or none do, and a second release waits for the first to finish.
func Migrate(ctx context.Context, db *sql.DB) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer cleanUp(tx.Rollback)
	if _, err := tx.ExecContext(ctx, `SELECT pg_advisory_xact_lock($1)`, migrationLock); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `
		CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL)`); err != nil {
		return err
	}
	names, err := fs.Glob(migrationFiles, "migrations/*.sql")
	if err != nil {
		return err
	}
	for _, name := range names {
		if err := applyMigration(ctx, tx, name); err != nil {
			return fmt.Errorf("%s: %w", name, err)
		}
	}
	return tx.Commit()
}

func applyMigration(ctx context.Context, tx *sql.Tx, name string) error {
	recorded, err := tx.ExecContext(ctx, `
		INSERT INTO schema_migrations (name, applied_at) VALUES ($1, $2) ON CONFLICT DO NOTHING`, name, time.Now().UTC())
	if err != nil {
		return err
	}
	if added, err := recorded.RowsAffected(); err != nil || added == 0 {
		return err
	}
	statements, err := migrationFiles.ReadFile(name)
	if err != nil {
		return err
	}
	_, err = tx.ExecContext(ctx, string(statements))
	return err
}
