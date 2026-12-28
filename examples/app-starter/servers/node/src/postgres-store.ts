import pg from "pg";
import { importedTaskPrefix, type OrgDigest, type Task, type TaskPatch, type TaskStore } from "./store.js";

type TaskRow = {
  id: string;
  organisation_id: string;
  title: string;
  completed: boolean;
  attachment_file_id: string | null;
  attachment_filename: string | null;
  created_by: string;
  created_at: Date;
  updated_at: Date;
};

const COLUMNS = `id, organisation_id, title, completed, attachment_file_id, attachment_filename,
  created_by, created_at, updated_at`;

function rowToTask(row: TaskRow): Task {
  const task: Task = {
    id: row.id,
    organisationId: row.organisation_id,
    title: row.title,
    completed: row.completed,
    createdBy: row.created_by,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
  if (row.attachment_file_id) task.attachmentFileId = row.attachment_file_id;
  if (row.attachment_filename) task.attachmentFilename = row.attachment_filename;
  return task;
}

/** Connects with the TLS settings in the URL, and fails at once if the database cannot be used. */
export async function connectPool(connectionString: string): Promise<pg.Pool> {
  const pool = new pg.Pool({ connectionString, max: 10, connectionTimeoutMillis: 10_000 });
  // The database may close an idle connection. The pool replaces it; without this listener Node would exit.
  pool.on("error", (error) => console.error("idle database connection closed:", error.message));
  try {
    await pool.query("SELECT 1");
  } catch (error) {
    await pool.end();
    throw error;
  }
  return pool;
}

export class PostgresTaskStore implements TaskStore {
  readonly storageName = "postgres" as const;

  constructor(private readonly pool: pg.Pool) {}

  async close(): Promise<void> {
    await this.pool.end();
  }

  async list(orgId: string): Promise<Task[]> {
    const res = await this.pool.query<TaskRow>(
      `SELECT ${COLUMNS}
       FROM tasks
       WHERE organisation_id = $1
       ORDER BY created_at DESC`,
      [orgId],
    );
    return res.rows.map(rowToTask);
  }

  async summarizeByOrganisation(): Promise<OrgDigest[]> {
    const res = await this.pool.query<{ organisation_id: string; open_count: string; completed_count: string }>(
      `SELECT organisation_id,
              COUNT(*) FILTER (WHERE NOT completed)::text AS open_count,
              COUNT(*) FILTER (WHERE completed)::text AS completed_count
       FROM tasks
       GROUP BY organisation_id
       ORDER BY organisation_id ASC`,
    );
    return res.rows.map((row) => {
      const openCount = Number(row.open_count);
      const completedCount = Number(row.completed_count);
      return {
        organisationId: row.organisation_id,
        openCount,
        completedCount,
        totalCount: openCount + completedCount,
      };
    });
  }

  async create(task: Task): Promise<Task> {
    const res = await this.pool.query<TaskRow>(
      `INSERT INTO tasks (id, organisation_id, title, completed, created_by, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING ${COLUMNS}`,
      [task.id, task.organisationId, task.title, task.completed, task.createdBy, task.createdAt, task.updatedAt],
    );
    return rowToTask(res.rows[0]);
  }

  async createMissing(tasks: Task[]): Promise<void> {
    await this.pool.query(
      `INSERT INTO tasks (id, organisation_id, title, completed, created_by, created_at, updated_at)
       SELECT id, "organisationId", title, completed, "createdBy", "createdAt", "updatedAt"
       FROM jsonb_to_recordset($1::jsonb) AS task(
         id text, "organisationId" text, title text, completed boolean, "createdBy" text,
         "createdAt" timestamptz, "updatedAt" timestamptz)
       ON CONFLICT (id) DO NOTHING`,
      [JSON.stringify(tasks)],
    );
  }

  async deleteImported(orgId: string, importId: string): Promise<void> {
    await this.pool.query(`DELETE FROM tasks WHERE organisation_id = $1 AND starts_with(id, $2)`, [
      orgId,
      importedTaskPrefix(importId),
    ]);
  }

  async update(orgId: string, taskId: string, patch: TaskPatch): Promise<Task | null> {
    const res = await this.pool.query<TaskRow>(
      `UPDATE tasks
       SET title = COALESCE($3, title),
           completed = COALESCE($4, completed),
           updated_at = $5
       WHERE id = $1 AND organisation_id = $2
       RETURNING ${COLUMNS}`,
      [taskId, orgId, patch.title ?? null, patch.completed ?? null, new Date().toISOString()],
    );
    return res.rows[0] ? rowToTask(res.rows[0]) : null;
  }

  async toggleComplete(orgId: string, taskId: string): Promise<Task | null> {
    const res = await this.pool.query<TaskRow>(
      `UPDATE tasks
       SET completed = NOT completed, updated_at = $3
       WHERE id = $1 AND organisation_id = $2
       RETURNING ${COLUMNS}`,
      [taskId, orgId, new Date().toISOString()],
    );
    return res.rows[0] ? rowToTask(res.rows[0]) : null;
  }

  async setAttachment(orgId: string, taskId: string, fileId: string, filename: string): Promise<Task | null> {
    const res = await this.pool.query<TaskRow>(
      `UPDATE tasks
       SET attachment_file_id = $3, attachment_filename = $4, updated_at = $5
       WHERE id = $1 AND organisation_id = $2
       RETURNING ${COLUMNS}`,
      [taskId, orgId, fileId, filename, new Date().toISOString()],
    );
    return res.rows[0] ? rowToTask(res.rows[0]) : null;
  }

  async get(orgId: string, taskId: string): Promise<Task | null> {
    const res = await this.pool.query<TaskRow>(
      `SELECT ${COLUMNS}
       FROM tasks
       WHERE id = $1 AND organisation_id = $2`,
      [taskId, orgId],
    );
    return res.rows[0] ? rowToTask(res.rows[0]) : null;
  }

  async delete(orgId: string, taskId: string): Promise<boolean> {
    const res = await this.pool.query(`DELETE FROM tasks WHERE id = $1 AND organisation_id = $2`, [taskId, orgId]);
    return (res.rowCount ?? 0) > 0;
  }
}
