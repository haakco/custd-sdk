-- Shared PostgreSQL schema for examples/app-starter.
-- Every task row is strictly scoped by organisation_id from the verified Custd principal.

CREATE TABLE IF NOT EXISTS tasks (
    id                  TEXT        PRIMARY KEY,
    organisation_id     TEXT        NOT NULL,
    title               TEXT        NOT NULL,
    completed           BOOLEAN     NOT NULL DEFAULT FALSE,
    attachment_file_id  TEXT,
    attachment_filename TEXT,
    created_by          TEXT        NOT NULL,
    created_at          TIMESTAMPTZ NOT NULL,
    updated_at          TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tasks_organisation_created_at
    ON tasks (organisation_id, created_at DESC);
