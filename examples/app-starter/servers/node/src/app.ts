import { randomUUID } from "node:crypto";
import type { IncomingMessage, RequestListener, ServerResponse } from "node:http";
import {
  APP_USER_GATEWAY_PREFIX,
  type ApplicationPrincipal,
  type AppUserGateway,
  type CustdClient,
} from "@haakco/custd-sdk";
import { sendEmail } from "./email.js";
import { notFound, Refusal, readBody, readJson, writeJson } from "./http.js";
import { createGateway } from "./imports.js";
import { visitorOf } from "./visitor.js";
import type { Task, TaskPatch, TaskStore } from "./store.js";

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

type Call = { req: IncomingMessage; principal: ApplicationPrincipal; organisationId: string; taskId: string };
type Reply = [status: number, body?: unknown];
type Route = { method: string; path: RegExp; administrator?: true; run: (call: Call) => Promise<Reply> };

/** Answers the web app. Everything under /api/ needs a Custd sign-in. */
export function createApp(client: CustdClient, store: TaskStore): RequestListener {
  const signIn = createSignIn(client, store);
  const routes = taskRoutes(client, store);

  async function answer(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const { pathname, searchParams } = new URL(req.url ?? "/", "http://localhost");
    if (pathname === "/healthz") return writeJson(res, 200, { ok: true, storage: store.storageName });
    if (!pathname.startsWith("/api/")) throw notFound();
    // No sign-in: it answers each caller with that caller's own address.
    if (pathname === "/api/visitor" && req.method === "GET") return writeJson(res, 200, visitorOf(req.headers));

    // Check the sign-in before anything else, so a stranger's body is never read.
    const [scheme, token] = (req.headers.authorization ?? "").split(" ");
    const { principal, gateway } = await signIn(scheme.toLowerCase() === "bearer" ? (token ?? "") : "");

    if (pathname.startsWith(`${APP_USER_GATEWAY_PREFIX}/`)) {
      const reply = await gateway.handle({
        method: req.method ?? "GET",
        path: pathname.slice(APP_USER_GATEWAY_PREFIX.length),
        query: searchParams,
        body: await readBody(req, MAX_ATTACHMENT_BYTES),
        bearerToken: token,
      });
      res.writeHead(reply.status, reply.headers).end(reply.body);
      return;
    }

    for (const route of routes) {
      const match = route.method === req.method && route.path.exec(pathname);
      if (!match) continue;
      if (route.administrator && principal.role !== "administrator" && !principal.roles.includes("administrator")) {
        throw new Refusal(403, "administrator_required");
      }
      const { organisationId } = principal;
      return writeJson(res, ...(await route.run({ req, principal, organisationId, taskId: match[1] })));
    }
    throw notFound();
  }

  return (req, res) => {
    answer(req, res).catch((error: unknown) => {
      const refusal = error instanceof Refusal ? error : new Refusal(500, "internal_error", error);
      if (refusal.status >= 500) console.error(`${req.method} ${req.url?.split("?")[0]}:`, refusal.cause);
      writeJson(res, refusal.status, { error: refusal.code });
    });
  };
}

type SignedIn = { principal: ApplicationPrincipal; gateway: AppUserGateway };

/** Checks a token of the web app or, when the app has them, of its command line tool and desktop app. */
function createSignIn(client: CustdClient, store: TaskStore): (token: string) => Promise<SignedIn> {
  const verifiers = [client.app.verifier()];
  // Custd gives native apps their own audience.
  if (client.app.applicationNativeAudience) verifiers.push(client.app.nativeVerifier());
  const checks = verifiers.map((verifier) => ({ verifier, gateway: createGateway(client, verifier, store) }));

  return async (token) => {
    let refused: unknown;
    for (const { verifier, gateway } of checks) {
      try {
        return { principal: await verifier.verify(token), gateway };
      } catch (cause) {
        refused = cause;
      }
    }
    throw new Refusal(401, "unauthorized", refused);
  };
}

function taskRoutes(client: CustdClient, store: TaskStore): Route[] {
  const task = "/api/tasks/([A-Za-z0-9_-]+)";
  const custdFailed = (code: string) => (cause: unknown) => {
    throw new Refusal(502, code, cause);
  };

  return [
    {
      method: "GET",
      path: /^\/api\/me$/,
      run: async ({ principal: { subject, organisationId, role, roles } }) => [
        200,
        { subject, organisationId, role, roles },
      ],
    },
    {
      method: "GET",
      path: /^\/api\/tasks$/,
      run: async ({ organisationId }) => [200, { tasks: await store.list(organisationId) }],
    },
    {
      method: "POST",
      path: /^\/api\/tasks$/,
      run: async ({ req, principal, organisationId }) => {
        const { title } = readTaskPatch(await readJson(req));
        if (!title) throw new Refusal(400, "title_required");
        const now = new Date().toISOString();
        const created = await store.create({
          id: `task-${randomUUID()}`,
          organisationId,
          title,
          completed: false,
          createdBy: principal.subject,
          createdAt: now,
          updatedAt: now,
        });
        return [201, { task: created }];
      },
    },
    {
      method: "PATCH",
      path: new RegExp(`^${task}$`),
      run: async ({ req, organisationId, taskId }) => {
        const patch = readTaskPatch(await readJson(req));
        return [200, { task: found(await store.update(organisationId, taskId, patch)) }];
      },
    },
    {
      method: "DELETE",
      path: new RegExp(`^${task}$`),
      administrator: true,
      run: async ({ organisationId, taskId }) => {
        if (!(await store.delete(organisationId, taskId))) throw notFound();
        return [204];
      },
    },
    {
      method: "POST",
      path: new RegExp(`^${task}/complete$`),
      run: async ({ organisationId, taskId }) => [
        200,
        { task: found(await store.toggleComplete(organisationId, taskId)) },
      ],
    },
    {
      // Stores the request body, whatever its type, as the task's one attachment.
      method: "PUT",
      path: new RegExp(`^${task}/attachment$`),
      run: async ({ req, organisationId, taskId }) => {
        found(await store.get(organisationId, taskId));
        const filename = readFilename(req.headers["x-filename"]);
        const content = await readBody(req, MAX_ATTACHMENT_BYTES);
        if (content.length === 0) throw new Refusal(400, "invalid_attachment");
        const stored = await client.app.files
          .uploadFile(organisationId, content, {
            profile: "document",
            filename,
            declaredContentType: req.headers["content-type"] || "application/octet-stream",
          })
          .catch(custdFailed("upload_failed"));
        const { fileId, originalFilename } = stored;
        return [200, { task: found(await store.setAttachment(organisationId, taskId, fileId, originalFilename)) }];
      },
    },
    {
      // Gives the browser a short-lived link, so downloads never pass through this server.
      method: "GET",
      path: new RegExp(`^${task}/attachment$`),
      run: async ({ organisationId, taskId }) => {
        const { attachmentFileId } = found(await store.get(organisationId, taskId));
        if (!attachmentFileId) throw notFound();
        const grant = await client.app.files
          .createDownloadGrant(organisationId, attachmentFileId, { disposition: "attachment", ttlSeconds: 300 })
          .catch(custdFailed("grant_failed"));
        return [200, { downloadUrl: grant.downloadUrl }];
      },
    },
    {
      // For administrators: the email goes to any address they type.
      method: "POST",
      path: new RegExp(`^${task}/notify$`),
      administrator: true,
      run: async ({ req, organisationId, taskId }) => {
        const title = shortTitle(found(await store.get(organisationId, taskId)).title);
        const { recipientEmail } = await readJson(req);
        const recipient = typeof recipientEmail === "string" ? recipientEmail.trim() : "";
        if (!recipient) throw new Refusal(400, "recipient_email_required");
        const { status, notificationId } = await sendEmail(client, {
          // Custd sends each source key once, so every reminder needs its own.
          sourceKey: `task-reminder:${taskId}:${randomUUID()}`,
          eventKey: "task.reminder",
          recipientEmail: recipient,
          title: `Reminder: ${title}`,
          body: `The task "${title}" is waiting for you.`,
        }).catch(custdFailed("notify_failed"));
        return [202, { status, notificationId }];
      },
    },
  ];
}

/** Leaves room for "Reminder: " in the 255 bytes Custd allows for a title, and never splits a character. */
function shortTitle(title: string): string {
  // With `stream`, a character cut in half at the end is left out.
  return new TextDecoder().decode(Buffer.from(title).subarray(0, 245), { stream: true });
}

function found(task: Task | null): Task {
  if (!task) throw notFound();
  return task;
}

/** Reads {title, completed}; both may be left out. */
function readTaskPatch(body: Record<string, unknown>): TaskPatch {
  const patch: TaskPatch = {};
  if (body.title !== undefined) {
    if (typeof body.title !== "string" || body.title.includes("\0")) throw new Refusal(400, "invalid_title");
    patch.title = body.title.trim();
    if (!patch.title) throw new Refusal(400, "title_required");
  }
  if (body.completed !== undefined) {
    if (typeof body.completed !== "boolean") throw new Refusal(400, "invalid_completed");
    patch.completed = body.completed;
  }
  return patch;
}

/** Decodes X-Filename. The web app percent-encodes it, because a header cannot carry every letter. */
function readFilename(header: string | string[] | undefined): string {
  let name: string;
  try {
    name = decodeURIComponent(String(header ?? "")).trim();
  } catch {
    throw new Refusal(400, "invalid_filename");
  }
  if (/\p{Cc}/u.test(name)) throw new Refusal(400, "invalid_filename");
  return name || "attachment.bin";
}
