import { randomUUID } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { pathToFileURL } from "node:url";
import {
  APP_USER_GATEWAY_PREFIX,
  AppUserGateway,
  type AppUserImportedRow,
  type ApplicationPrincipal,
  CustdClient,
} from "@haakco/custd-sdk";
import pg from "pg";

const { Pool } = pg;

export type Task = {
  id: string;
  organisationId: string;
  title: string;
  completed: boolean;
  attachmentFileId?: string;
  attachmentFilename?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export type TaskPatch = {
  title?: string;
  completed?: boolean;
};

export type OrgDigest = {
  organisationId: string;
  openCount: number;
  completedCount: number;
  totalCount: number;
};

export type DigestReport = {
  event: "daily_digest";
  storage: "postgres" | "memory";
  organisations: OrgDigest[];
  totalTasks: number;
  openTasks: number;
  completedTasks: number;
  notified: number;
  generatedAt: string;
};

export interface TaskStore {
  readonly storageName: "postgres" | "memory";
  list(orgId: string): Promise<Task[]>;
  summarizeByOrganisation(): Promise<OrgDigest[]>;
  create(task: Task): Promise<Task>;
  /** Stores the tasks whose ID is not stored yet, so a repeated import changes nothing. */
  createMissing(tasks: Task[]): Promise<void>;
  deleteImported(orgId: string, importId: string): Promise<void>;
  update(orgId: string, taskId: string, patch: TaskPatch): Promise<Task | null>;
  toggleComplete(orgId: string, taskId: string): Promise<Task | null>;
  setAttachment(orgId: string, taskId: string, fileId: string, filename: string): Promise<Task | null>;
  get(orgId: string, taskId: string): Promise<Task | null>;
  delete(orgId: string, taskId: string): Promise<boolean>;
  close?(): Promise<void>;
}

/**
 * Starts the ID of every task from one import. The row number completes it, so each row becomes at most one task
 * however often the import is handed over.
 */
const importedTaskPrefix = (importId: string) => `task-import-${importId}-`;

type TaskRow = {
  id: string;
  organisation_id: string;
  title: string;
  completed: boolean;
  attachment_file_id: string | null;
  attachment_filename: string | null;
  created_by: string;
  created_at: Date | string;
  updated_at: Date | string;
};

function rowToTask(row: TaskRow): Task {
  const task: Task = {
    id: row.id,
    organisationId: row.organisation_id,
    title: row.title,
    completed: row.completed,
    createdBy: row.created_by,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
  };
  if (row.attachment_file_id) task.attachmentFileId = row.attachment_file_id;
  if (row.attachment_filename) task.attachmentFilename = row.attachment_filename;
  return task;
}

export class PostgresTaskStore implements TaskStore {
  readonly storageName = "postgres" as const;

  constructor(private readonly pool: pg.Pool) {}

  static async connect(connectionString: string): Promise<PostgresTaskStore> {
    const pool = new Pool({ connectionString, max: 10 });
    try {
      await pool.query("SELECT 1");
    } catch (err) {
      await pool.end().catch(() => undefined);
      throw err;
    }
    return new PostgresTaskStore(pool);
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  async list(orgId: string): Promise<Task[]> {
    const res = await this.pool.query<TaskRow>(
      `SELECT id, organisation_id, title, completed, attachment_file_id, attachment_filename,
              created_by, created_at, updated_at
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
       RETURNING id, organisation_id, title, completed, attachment_file_id, attachment_filename,
                 created_by, created_at, updated_at`,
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
       RETURNING id, organisation_id, title, completed, attachment_file_id, attachment_filename,
                 created_by, created_at, updated_at`,
      [taskId, orgId, patch.title ?? null, patch.completed ?? null, new Date().toISOString()],
    );
    return res.rows[0] ? rowToTask(res.rows[0]) : null;
  }

  async toggleComplete(orgId: string, taskId: string): Promise<Task | null> {
    const res = await this.pool.query<TaskRow>(
      `UPDATE tasks
       SET completed = NOT completed, updated_at = $3
       WHERE id = $1 AND organisation_id = $2
       RETURNING id, organisation_id, title, completed, attachment_file_id, attachment_filename,
                 created_by, created_at, updated_at`,
      [taskId, orgId, new Date().toISOString()],
    );
    return res.rows[0] ? rowToTask(res.rows[0]) : null;
  }

  async setAttachment(orgId: string, taskId: string, fileId: string, filename: string): Promise<Task | null> {
    const res = await this.pool.query<TaskRow>(
      `UPDATE tasks
       SET attachment_file_id = $3, attachment_filename = $4, updated_at = $5
       WHERE id = $1 AND organisation_id = $2
       RETURNING id, organisation_id, title, completed, attachment_file_id, attachment_filename,
                 created_by, created_at, updated_at`,
      [taskId, orgId, fileId, filename, new Date().toISOString()],
    );
    return res.rows[0] ? rowToTask(res.rows[0]) : null;
  }

  async get(orgId: string, taskId: string): Promise<Task | null> {
    const res = await this.pool.query<TaskRow>(
      `SELECT id, organisation_id, title, completed, attachment_file_id, attachment_filename,
              created_by, created_at, updated_at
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

export class MemoryTaskStore implements TaskStore {
  readonly storageName = "memory" as const;
  private readonly rows = new Map<string, Task>();

  async list(orgId: string): Promise<Task[]> {
    return [...this.rows.values()]
      .filter((t) => t.organisationId === orgId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async summarizeByOrganisation(): Promise<OrgDigest[]> {
    const byOrg = new Map<string, OrgDigest>();
    for (const task of this.rows.values()) {
      const entry = byOrg.get(task.organisationId) ?? {
        organisationId: task.organisationId,
        openCount: 0,
        completedCount: 0,
        totalCount: 0,
      };
      if (task.completed) entry.completedCount += 1;
      else entry.openCount += 1;
      entry.totalCount += 1;
      byOrg.set(task.organisationId, entry);
    }
    return [...byOrg.values()].sort((a, b) => a.organisationId.localeCompare(b.organisationId));
  }
  async create(task: Task): Promise<Task> {
    this.rows.set(task.id, task);
    return task;
  }
  async createMissing(tasks: Task[]): Promise<void> {
    for (const task of tasks) if (!this.rows.has(task.id)) this.rows.set(task.id, task);
  }
  async deleteImported(orgId: string, importId: string): Promise<void> {
    const prefix = importedTaskPrefix(importId);
    for (const task of this.rows.values()) {
      if (task.organisationId === orgId && task.id.startsWith(prefix)) this.rows.delete(task.id);
    }
  }
  async update(orgId: string, taskId: string, patch: TaskPatch): Promise<Task | null> {
    const task = this.rows.get(taskId);
    if (!task || task.organisationId !== orgId) return null;
    const updated: Task = {
      ...task,
      title: patch.title ?? task.title,
      completed: patch.completed ?? task.completed,
      updatedAt: new Date().toISOString(),
    };
    this.rows.set(taskId, updated);
    return updated;
  }
  async toggleComplete(orgId: string, taskId: string): Promise<Task | null> {
    const task = this.rows.get(taskId);
    if (!task || task.organisationId !== orgId) return null;
    const updated = { ...task, completed: !task.completed, updatedAt: new Date().toISOString() };
    this.rows.set(taskId, updated);
    return updated;
  }
  async setAttachment(orgId: string, taskId: string, fileId: string, filename: string): Promise<Task | null> {
    const task = this.rows.get(taskId);
    if (!task || task.organisationId !== orgId) return null;
    const updated = { ...task, attachmentFileId: fileId, attachmentFilename: filename, updatedAt: new Date().toISOString() };
    this.rows.set(taskId, updated);
    return updated;
  }
  async get(orgId: string, taskId: string): Promise<Task | null> {
    const task = this.rows.get(taskId);
    return task && task.organisationId === orgId ? task : null;
  }
  async delete(orgId: string, taskId: string): Promise<boolean> {
    const task = this.rows.get(taskId);
    if (!task || task.organisationId !== orgId) return false;
    return this.rows.delete(taskId);
  }
}

/** Emails a task reminder through Custd. It needs no template: Custd sends the title and body. */
export async function sendTaskReminder(client: CustdClient, task: Task, recipientEmail: string) {
  const sent = await client.app.inbox.notify({
    sourceKey: `task-reminder:${task.id}:${recipientEmail}`,
    eventKey: "task.reminder",
    // The address may belong to someone without an account, so it stands in for the person.
    recipientSubject: recipientEmail,
    recipientEmail,
    preferredChannels: ["email"],
    title: `Reminder: ${task.title}`,
    body: `The task "${task.title}" is waiting for you.`,
  });
  if (sent.chosenChannel !== "email") throw new Error(`reminder was not sent: ${sent.status}`);
  return sent;
}

/** Answers the web app's Custd screens, and turns imported rows into tasks. */
function createGateway(client: CustdClient, store: TaskStore): AppUserGateway {
  return new AppUserGateway(client.app, {
    imports: {
      fields: [{ name: "title", type: "string", required: true, label: "Task title" }],
      onCommitted: (principal, importId, rows) =>
        store.createMissing(rows.map((row) => importedTask(principal, importId, row))),
      onUndone: (principal, importId) => store.deleteImported(principal.organisationId, importId),
    },
  });
}

function importedTask(principal: ApplicationPrincipal, importId: string, row: AppUserImportedRow): Task {
  const now = new Date().toISOString();
  const rawTitle = row.values.title;
  return {
    id: `${importedTaskPrefix(importId)}${row.rowNumber}`,
    organisationId: principal.organisationId,
    title: typeof rawTitle === "string" ? rawTitle.trim() : "",
    completed: false,
    createdBy: principal.subject,
    createdAt: now,
    updatedAt: now,
  };
}

function isAdmin(principal: ApplicationPrincipal): boolean {
  return principal.role === "administrator" || principal.roles.includes("administrator");
}

const MAX_BODY_BYTES = 1024 * 1024;
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const MAX_ATTACHMENT_JSON_BYTES = 14 * 1024 * 1024;
const MAX_CUSTD_BODY_BYTES = 10 * 1024 * 1024;

class RequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

function writeJson(res: ServerResponse, status: number, body: unknown) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (status === 413) headers.connection = "close";
  res.writeHead(status, headers);
  res.end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage, maxBytes = MAX_BODY_BYTES): Promise<Buffer> {
  const rawLength = req.headers["content-length"];
  if (typeof rawLength === "string" && rawLength.trim() !== "") {
    const declared = Number(rawLength.trim());
    if (Number.isFinite(declared) && declared > maxBytes) {
      req.resume();
      throw new RequestError(413, "payload_too_large");
    }
  }
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      req.resume();
      throw new RequestError(413, "payload_too_large");
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

function parseJsonBody<T extends Record<string, unknown>>(raw: Buffer): { ok: true; value: T } | { ok: false } {
  try {
    const parsed: unknown = JSON.parse(raw.toString("utf8") || "{}");
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return { ok: false };
    }
    return { ok: true, value: parsed as T };
  } catch {
    return { ok: false };
  }
}

function decodePathParam(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    throw new RequestError(400, "invalid_path_encoding");
  }
}

function extractBearerToken(header: string | undefined): string {
  if (!header) return "";
  return header.slice(0, 7).toLowerCase() === "bearer " ? header.slice(7).trim() : "";
}

function requestMediaType(req: IncomingMessage): string {
  return typeof req.headers["content-type"] === "string"
    ? req.headers["content-type"].split(";")[0].trim().toLowerCase()
    : "";
}

function parseAttachment(
  req: IncomingMessage,
  raw: Buffer,
): { filename: string; contentType: string; bytes: Buffer } | null {
  if (requestMediaType(req) === "application/json") {
    const parsed = parseJsonBody<{ filename?: unknown; contentType?: unknown; contentBase64?: unknown }>(raw);
    if (!parsed.ok || typeof parsed.value.contentBase64 !== "string" || !parsed.value.contentBase64.trim()) {
      return null;
    }
    if (parsed.value.filename !== undefined && typeof parsed.value.filename !== "string") {
      return null;
    }
    if (parsed.value.contentType !== undefined && typeof parsed.value.contentType !== "string") {
      return null;
    }
    const b64 = parsed.value.contentBase64.trim();
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(b64) || b64.length % 4 !== 0) return null;
    const bytes = Buffer.from(b64, "base64");
    if (bytes.length > MAX_ATTACHMENT_BYTES) {
      throw new RequestError(413, "payload_too_large");
    }
    const filename = typeof parsed.value.filename === "string" ? parsed.value.filename.trim() : "";
    const contentType = typeof parsed.value.contentType === "string" ? parsed.value.contentType.trim() : "";
    return {
      filename: filename || "attachment.bin",
      contentType: contentType || "application/octet-stream",
      bytes,
    };
  }
  const rawFilename = typeof req.headers["x-filename"] === "string" ? req.headers["x-filename"].trim() : "";
  const rawContentType = typeof req.headers["content-type"] === "string" ? req.headers["content-type"].trim() : "";
  return {
    filename: rawFilename || "attachment.bin",
    contentType: rawContentType || "application/octet-stream",
    bytes: raw,
  };
}

export function createTaskHandler(client: CustdClient, store: TaskStore) {
  const verifier = client.app.verifier();
  const gateway = createGateway(client, store);

  return async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    try {
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      const method = req.method ?? "GET";

      if (url.pathname === "/healthz" && method === "GET") {
        return writeJson(res, 200, { ok: true, storage: store.storageName });
      }

      const token = extractBearerToken(req.headers.authorization);
      if (url.pathname.startsWith(`${APP_USER_GATEWAY_PREFIX}/`)) {
        const answer = await gateway.handle({
          method,
          path: url.pathname.slice(APP_USER_GATEWAY_PREFIX.length),
          query: url.searchParams,
          body: await readBody(req, MAX_CUSTD_BODY_BYTES),
          bearerToken: token,
        });
        res.writeHead(answer.status, answer.headers);
        res.end(answer.body);
        return;
      }

      let principal: ApplicationPrincipal;
      try {
        principal = await verifier.verify(token);
      } catch {
        return writeJson(res, 401, { error: "unauthorized" });
      }

      if (url.pathname === "/api/me" && method === "GET") {
        return writeJson(res, 200, {
          subject: principal.subject,
          organisationId: principal.organisationId,
          role: principal.role,
          roles: principal.roles,
        });
      }

      if (url.pathname === "/api/tasks" && method === "GET") {
        return writeJson(res, 200, { tasks: await store.list(principal.organisationId) });
      }

      if (url.pathname === "/api/tasks" && method === "POST") {
        const parsed = parseJsonBody<{ title?: unknown }>(await readBody(req));
        const title = parsed.ok && typeof parsed.value.title === "string" ? parsed.value.title.trim() : "";
        if (!title) return writeJson(res, 400, { error: "title_required" });
        const now = new Date().toISOString();
        const created = await store.create({
          id: `task-${randomUUID()}`,
          organisationId: principal.organisationId,
          title,
          completed: false,
          createdBy: principal.subject,
          createdAt: now,
          updatedAt: now,
        });
        return writeJson(res, 201, { task: created });
      }

      const complete = url.pathname.match(/^\/api\/tasks\/([^/]+)\/complete$/);
      if (complete && method === "POST") {
        const updated = await store.toggleComplete(principal.organisationId, decodePathParam(complete[1]));
        return updated ? writeJson(res, 200, { task: updated }) : writeJson(res, 404, { error: "not_found" });
      }

      const attachment = url.pathname.match(/^\/api\/tasks\/([^/]+)\/attachment$/);
      if (attachment && method === "POST") {
        const taskId = decodePathParam(attachment[1]);
        const existing = await store.get(principal.organisationId, taskId);
        if (!existing) return writeJson(res, 404, { error: "not_found" });
        const bodyLimit =
          requestMediaType(req) === "application/json" ? MAX_ATTACHMENT_JSON_BYTES : MAX_ATTACHMENT_BYTES;
        const parsed = parseAttachment(req, await readBody(req, bodyLimit));
        if (!parsed) return writeJson(res, 400, { error: "invalid_attachment" });
        const uploaded = await client.app.files.uploadFile(principal.organisationId, parsed.bytes, {
          profile: "document",
          filename: parsed.filename,
          declaredContentType: parsed.contentType,
        });
        const updated = await store.setAttachment(
          principal.organisationId,
          existing.id,
          uploaded.fileId,
          uploaded.originalFilename,
        );
        if (!updated) return writeJson(res, 404, { error: "not_found" });
        return writeJson(res, 200, { task: updated });
      }

      if (attachment && method === "GET") {
        const existing = await store.get(principal.organisationId, decodePathParam(attachment[1]));
        if (!existing?.attachmentFileId) return writeJson(res, 404, { error: "not_found" });
        const grant = await client.app.files.createDownloadGrant(principal.organisationId, existing.attachmentFileId, {
          disposition: "attachment",
          ttlSeconds: 300,
        });
        return writeJson(res, 200, { downloadUrl: grant.downloadUrl });
      }

      const remind = url.pathname.match(/^\/api\/tasks\/([^/]+)\/remind$/);
      if (remind && method === "POST") {
        const existing = await store.get(principal.organisationId, decodePathParam(remind[1]));
        if (!existing) return writeJson(res, 404, { error: "not_found" });
        const parsed = parseJsonBody<{ recipientEmail?: unknown }>(await readBody(req));
        const recipient =
          parsed.ok && typeof parsed.value.recipientEmail === "string" ? parsed.value.recipientEmail.trim() : "";
        if (!recipient) return writeJson(res, 400, { error: "recipient_email_required" });
        const sent = await sendTaskReminder(client, existing, recipient);
        return writeJson(res, 200, { notificationId: sent.notificationId });
      }

      const notify = url.pathname.match(/^\/api\/tasks\/([^/]+)\/notify$/);
      if (notify && method === "POST") {
        if (!isAdmin(principal)) return writeJson(res, 403, { error: "administrator_required" });
        const existing = await store.get(principal.organisationId, decodePathParam(notify[1]));
        if (!existing) return writeJson(res, 404, { error: "not_found" });
        const parsed = parseJsonBody<{ recipientEmail?: unknown }>(await readBody(req));
        const recipient =
          parsed.ok && typeof parsed.value.recipientEmail === "string" ? parsed.value.recipientEmail.trim() : "";
        if (!recipient) return writeJson(res, 400, { error: "recipient_email_required" });
        const sent = await sendTaskReminder(client, existing, recipient);
        return writeJson(res, 202, {
          status: sent.status,
          notificationId: sent.notificationId,
        });
      }

      const single = url.pathname.match(/^\/api\/tasks\/([^/]+)$/);
      if (single && method === "PATCH") {
        const taskId = decodePathParam(single[1]);
        const parsed = parseJsonBody<{ title?: unknown; completed?: unknown }>(await readBody(req));
        if (!parsed.ok) return writeJson(res, 400, { error: "invalid_json" });
        const patch: TaskPatch = {};
        if (parsed.value.title !== undefined) {
          if (typeof parsed.value.title !== "string") {
            return writeJson(res, 400, { error: "invalid_title" });
          }
          const title = parsed.value.title.trim();
          if (!title) return writeJson(res, 400, { error: "title_required" });
          patch.title = title;
        }
        if (parsed.value.completed !== undefined) {
          if (typeof parsed.value.completed !== "boolean") {
            return writeJson(res, 400, { error: "invalid_completed" });
          }
          patch.completed = parsed.value.completed;
        }
        const updated = await store.update(principal.organisationId, taskId, patch);
        return updated ? writeJson(res, 200, { task: updated }) : writeJson(res, 404, { error: "not_found" });
      }

      if (single && method === "DELETE") {
        if (!isAdmin(principal)) return writeJson(res, 403, { error: "administrator_required" });
        const deleted = await store.delete(principal.organisationId, decodePathParam(single[1]));
        if (!deleted) return writeJson(res, 404, { error: "not_found" });
        res.writeHead(204);
        res.end();
        return;
      }

      writeJson(res, 404, { error: "not_found" });
    } catch (err) {
      if (!res.headersSent) {
        if (err instanceof RequestError) {
          writeJson(res, err.status, { error: err.code });
        } else {
          writeJson(res, 500, { error: "internal_error" });
        }
      }
    }
  };
}

export function hasDigestFlag(argv: readonly string[]): boolean {
  return argv.includes("--digest") || argv.includes("--run-digest");
}

export async function runDailyDigest(
  store: TaskStore,
  options?: { client?: CustdClient; recipientEmail?: string },
): Promise<DigestReport> {
  const organisations = await store.summarizeByOrganisation();
  const generatedAt = new Date().toISOString();
  let totalTasks = 0;
  let openTasks = 0;
  let completedTasks = 0;
  for (const org of organisations) {
    totalTasks += org.totalCount;
    openTasks += org.openCount;
    completedTasks += org.completedCount;
  }
  let notified = 0;
  const recipient = typeof options?.recipientEmail === "string" ? options.recipientEmail.trim() : "";
  if (options?.client && recipient) {
    const sent = await options.client.app.inbox.notify({
      sourceKey: `daily-digest:${generatedAt.slice(0, 10)}:${recipient}`,
      eventKey: "task.daily_digest",
      recipientSubject: recipient,
      recipientEmail: recipient,
      preferredChannels: ["email"],
      title: `Daily task digest: ${openTasks} open tasks`,
      body: `Daily digest across ${organisations.length} organisations: ${openTasks} open, ${completedTasks} completed (${totalTasks} total).`,
    });
    if (sent.chosenChannel !== "email") throw new Error(`digest was not sent: ${sent.status}`);
    notified = 1;
  }
  return {
    event: "daily_digest",
    storage: store.storageName,
    organisations,
    totalTasks,
    openTasks,
    completedTasks,
    notified,
    generatedAt,
  };
}

export async function createStoreFromEnv(env: NodeJS.ProcessEnv = process.env): Promise<TaskStore> {
  const dsn = (env.DATABASE_URL ?? "").trim();
  if (dsn) {
    return PostgresTaskStore.connect(dsn);
  }
  return new MemoryTaskStore();
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const store = await createStoreFromEnv();
  if (hasDigestFlag(process.argv)) {
    try {
      const recipientEmail = (process.env.DIGEST_RECIPIENT_EMAIL ?? "").trim();
      const client = recipientEmail ? CustdClient.fromEnvironment() : undefined;
      const report = await runDailyDigest(store, { client, recipientEmail });
      console.log(JSON.stringify(report));
    } finally {
      await store.close?.();
    }
    process.exit(0);
  }
  const client = CustdClient.fromEnvironment();
  const port = Number(process.env.PORT ?? 8080);
  const server = createServer(createTaskHandler(client, store));
  server.listen(port, "0.0.0.0", () => {
    console.log(`app-starter Node server listening on 0.0.0.0:${port} (storage=${store.storageName})`);
  });
  const shutdown = async () => {
    server.close();
    await store.close?.();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());
}
