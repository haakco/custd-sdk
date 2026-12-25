import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { type ApplicationPrincipal, CustdClient } from "@haakco/custd-sdk";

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

export interface TaskStore {
  list(orgId: string): Promise<Task[]>;
  create(task: Task): Promise<Task>;
  toggleComplete(orgId: string, taskId: string): Promise<Task | null>;
  setAttachment(orgId: string, taskId: string, fileId: string, filename: string): Promise<Task | null>;
  get(orgId: string, taskId: string): Promise<Task | null>;
  delete(orgId: string, taskId: string): Promise<boolean>;
}

export class MemoryTaskStore implements TaskStore {
  private readonly rows = new Map<string, Task>();

  async list(orgId: string): Promise<Task[]> {
    return [...this.rows.values()].filter((t) => t.organisationId === orgId);
  }
  async create(task: Task): Promise<Task> {
    this.rows.set(task.id, task);
    return task;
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

/** Sends a task reminder email via Custd in under 10 lines. */
export function sendTaskReminder(client: CustdClient, task: Task, recipientEmail: string) {
  return client.app.notifications.sendAppNotification(client.app.environmentId, {
    templateKey: "task_reminder",
    sourceKey: `task-reminder:${task.id}:${recipientEmail}`,
    recipientEmail,
    variables: { taskTitle: task.title },
  });
}

function isAdmin(principal: ApplicationPrincipal): boolean {
  return principal.role === "administrator" || principal.roles.includes("administrator");
}

function writeJson(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks);
}

export function createTaskHandler(client: CustdClient, store: TaskStore) {
  const verifier = client.app.verifier();
  let seq = 0;

  return async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const method = req.method ?? "GET";

    if (url.pathname === "/healthz" && method === "GET") {
      return writeJson(res, 200, { status: "ok" });
    }

    const auth = req.headers.authorization ?? "";
    const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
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
      const payload = JSON.parse((await readBody(req)).toString("utf8") || "{}") as { title?: string };
      const title = (payload.title ?? "").trim();
      if (!title) return writeJson(res, 400, { error: "title_required" });
      seq += 1;
      const now = new Date().toISOString();
      const created = await store.create({
        id: `task-${seq}`,
        organisationId: principal.organisationId,
        title,
        completed: false,
        createdBy: principal.subject,
        createdAt: now,
        updatedAt: now,
      });
      return writeJson(res, 201, created);
    }

    const complete = url.pathname.match(/^\/api\/tasks\/([^/]+)\/complete$/);
    if (complete && method === "POST") {
      const updated = await store.toggleComplete(principal.organisationId, complete[1]);
      return updated ? writeJson(res, 200, updated) : writeJson(res, 404, { error: "not_found" });
    }

    const attachment = url.pathname.match(/^\/api\/tasks\/([^/]+)\/attachment$/);
    if (attachment && method === "POST") {
      const existing = await store.get(principal.organisationId, attachment[1]);
      if (!existing) return writeJson(res, 404, { error: "not_found" });
      const filename = String(req.headers["x-filename"] ?? "attachment.bin");
      const bytes = await readBody(req);
      const uploaded = await client.app.files.uploadFile(principal.organisationId, bytes, {
        profile: "document",
        filename,
        declaredContentType: String(req.headers["content-type"] ?? "application/octet-stream"),
      });
      const updated = await store.setAttachment(principal.organisationId, existing.id, uploaded.fileId, uploaded.originalFilename);
      return writeJson(res, 200, updated);
    }

    if (attachment && method === "GET") {
      const existing = await store.get(principal.organisationId, attachment[1]);
      if (!existing?.attachmentFileId) return writeJson(res, 404, { error: "not_found" });
      const grant = await client.app.files.createDownloadGrant(principal.organisationId, existing.attachmentFileId, {
        disposition: "attachment",
        ttlSeconds: 300,
      });
      return writeJson(res, 200, { downloadUrl: grant.downloadUrl });
    }

    const notify = url.pathname.match(/^\/api\/tasks\/([^/]+)\/notify$/);
    if (notify && method === "POST") {
      if (!isAdmin(principal)) return writeJson(res, 403, { error: "administrator_required" });
      const existing = await store.get(principal.organisationId, notify[1]);
      if (!existing) return writeJson(res, 404, { error: "not_found" });
      const payload = JSON.parse((await readBody(req)).toString("utf8") || "{}") as { recipientEmail?: string };
      const recipient = (payload.recipientEmail ?? "").trim();
      if (!recipient) return writeJson(res, 400, { error: "recipient_email_required" });
      const sent = await sendTaskReminder(client, existing, recipient);
      return writeJson(res, 202, { status: sent.state, sourceKey: sent.sourceKey });
    }

    const single = url.pathname.match(/^\/api\/tasks\/([^/]+)$/);
    if (single && method === "DELETE") {
      if (!isAdmin(principal)) return writeJson(res, 403, { error: "administrator_required" });
      const deleted = await store.delete(principal.organisationId, single[1]);
      if (!deleted) return writeJson(res, 404, { error: "not_found" });
      res.writeHead(204);
      res.end();
      return;
    }

    writeJson(res, 404, { error: "not_found" });
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const client = CustdClient.fromEnvironment();
  const port = Number(process.env.PORT ?? 8080);
  const server = createServer(createTaskHandler(client, new MemoryTaskStore()));
  server.listen(port, () => console.log(`app-starter Node server listening on :${port}`));
}
