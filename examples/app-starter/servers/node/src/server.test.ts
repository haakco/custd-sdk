import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CustdClient } from "@haakco/custd-sdk";
import { FakeCustd } from "@haakco/custd-sdk/testing";
import pg from "pg";
import { describe, expect, it } from "vitest";
import {
  createTaskHandler,
  hasDigestFlag,
  MemoryTaskStore,
  PostgresTaskStore,
  runDailyDigest,
  type Task,
} from "./server.js";

const here = dirname(fileURLToPath(import.meta.url));

function clientOf(fake: FakeCustd): CustdClient {
  return CustdClient.fromEnvironment(
    {
      CUSTD_API_URL: fake.origin,
      CUSTD_TOKEN_URL: `${fake.origin}/oauth/token`,
      CUSTD_API_AUDIENCE: "custd-api",
      CUSTD_APP_CLIENT_ID: "starter-client",
      CUSTD_APP_CLIENT_SECRET: "starter-secret",
      CUSTD_ENVIRONMENT_ID: fake.environmentId,
      CUSTD_ISSUER: fake.origin,
      CUSTD_APPLICATION_AUDIENCE: "starter-api",
    },
    { fetch: fake.fetch },
  );
}

describe("Node starter server with FakeCustd", () => {
  it("verifies tokens, isolates organisations, patches tasks, uploads files, and sends reminders", async () => {
    const fake = new FakeCustd({ audience: "starter-api" });
    const client = clientOf(fake);

    const server = createServer(createTaskHandler(client, new MemoryTaskStore()));
    await new Promise<void>((resolveListen) => server.listen(0, "127.0.0.1", resolveListen));
    const { port } = server.address() as AddressInfo;
    const base = `http://127.0.0.1:${port}`;

    try {
      const health = (await (await fetch(`${base}/healthz`)).json()) as { ok: boolean; storage: string };
      expect(health).toEqual({ ok: true, storage: "memory" });

      const adminA = fake.mintToken({
        subject: "user-alpha",
        organisationId: "org-alpha",
        role: "administrator",
        roles: ["administrator"],
      });
      const memberB = fake.mintToken({
        subject: "user-beta",
        organisationId: "org-beta",
        role: "member",
        roles: ["member"],
      });

      const createRes = await fetch(`${base}/api/tasks`, {
        method: "POST",
        headers: { Authorization: `Bearer ${adminA}`, "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Audit permissions" }),
      });
      expect(createRes.status).toBe(201);
      const { task } = (await createRes.json()) as { task: Task };
      expect(task.organisationId).toBe("org-alpha");

      const patchRes = await fetch(`${base}/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${adminA}`, "Content-Type": "application/json" },
        body: JSON.stringify({ completed: true, title: "Audit permissions thoroughly" }),
      });
      expect(patchRes.status).toBe(200);
      const patched = ((await patchRes.json()) as { task: Task }).task;
      expect(patched.completed).toBe(true);
      expect(patched.title).toBe("Audit permissions thoroughly");

      const crossPatch = await fetch(`${base}/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${memberB}`, "Content-Type": "application/json" },
        body: JSON.stringify({ completed: false }),
      });
      expect(crossPatch.status).toBe(404);

      const uploadRes = await fetch(`${base}/api/tasks/${task.id}/attachment`, {
        method: "POST",
        headers: { Authorization: `Bearer ${adminA}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: "notes.txt",
          contentType: "text/plain",
          contentBase64: Buffer.from("review notes").toString("base64"),
        }),
      });
      expect(uploadRes.status).toBe(200);
      const attached = ((await uploadRes.json()) as { task: Task }).task;
      expect(attached.attachmentFilename).toBe("notes.txt");
      expect(attached.attachmentFileId).toBeTruthy();

      const remindRes = await fetch(`${base}/api/tasks/${task.id}/remind`, {
        method: "POST",
        headers: { Authorization: `Bearer ${adminA}`, "Content-Type": "application/json" },
        body: JSON.stringify({ recipientEmail: "ops@alpha.test" }),
      });
      expect(remindRes.status).toBe(200);
      const reminded = (await remindRes.json()) as { notificationId: string };
      expect(reminded.notificationId).toBeTruthy();

      const listB = await fetch(`${base}/api/tasks`, { headers: { Authorization: `Bearer ${memberB}` } });
      expect(((await listB.json()) as { tasks: Task[] }).tasks).toHaveLength(0);

      const denied = await fetch(`${base}/api/tasks/${task.id}/notify`, {
        method: "POST",
        headers: { Authorization: `Bearer ${memberB}`, "Content-Type": "application/json" },
        body: JSON.stringify({ recipientEmail: "ops@beta.test" }),
      });
      expect(denied.status).toBe(403);
    } finally {
      await new Promise<void>((resolveClose) => server.close(() => resolveClose()));
    }
  });

  it("turns imported rows into tasks once, and removes them on undo", async () => {
    const fake = new FakeCustd({ audience: "starter-api" });
    const server = createServer(createTaskHandler(clientOf(fake), new MemoryTaskStore()));
    await new Promise<void>((resolveListen) => server.listen(0, "127.0.0.1", resolveListen));
    const { port } = server.address() as AddressInfo;
    const token = fake.mintToken({ subject: "user-alpha", organisationId: "org-alpha", role: "member" });
    const call = async (method: string, path: string, body?: unknown) => {
      const res = await fetch(`http://127.0.0.1:${port}${path}`, {
        method,
        headers: { Authorization: `Bearer ${token}` },
        body: body ? JSON.stringify(body) : undefined,
      });
      expect(res.status).toBeLessThan(400);
      return (await res.json()) as { importId: string; tasks: Task[] };
    };

    try {
      const csv = { filename: "t.csv", csvContent: "title\nPack boxes\nCall the bank\n" };
      const { importId } = await call("POST", "/api/custd/csv-imports", csv);
      await call("POST", `/api/custd/csv-imports/${importId}/commit`, { skipInvalid: true });
      await call("POST", `/api/custd/csv-imports/${importId}/commit`, { skipInvalid: true });
      const { tasks } = await call("GET", "/api/tasks");
      expect(tasks.map((task) => task.title).sort()).toEqual(["Call the bank", "Pack boxes"]);
      expect(tasks[0]).toMatchObject({ organisationId: "org-alpha", createdBy: "user-alpha" });

      await call("POST", `/api/custd/csv-imports/${importId}/undo`);
      expect((await call("GET", "/api/tasks")).tasks).toEqual([]);
    } finally {
      await new Promise<void>((resolveClose) => server.close(() => resolveClose()));
    }
  });

  it("rejects oversize bodies (413), non-object JSON (400), and malformed path encoding (400)", async () => {
    const fake = new FakeCustd({ audience: "starter-api" });
    const server = createServer(createTaskHandler(clientOf(fake), new MemoryTaskStore()));
    await new Promise<void>((resolveListen) => server.listen(0, "127.0.0.1", resolveListen));
    const { port } = server.address() as AddressInfo;
    const base = `http://127.0.0.1:${port}`;
    const adminToken = fake.mintToken({
      subject: "user-alpha",
      organisationId: "org-alpha",
      role: "administrator",
      roles: ["administrator"],
    });
    const headers = { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" };

    try {
      const createRes = await fetch(`${base}/api/tasks`, {
        method: "POST",
        headers,
        body: JSON.stringify({ title: "Seed task" }),
      });
      expect(createRes.status).toBe(201);
      const { task } = (await createRes.json()) as { task: Task };

      // Oversize body (> 1 MiB) returns 413.
      const hugePayload = JSON.stringify({ title: "x".repeat(1024 * 1024 + 64) });
      const oversizeCreate = await fetch(`${base}/api/tasks`, {
        method: "POST",
        headers,
        body: hugePayload,
      });
      expect(oversizeCreate.status).toBe(413);

      const oversizePatch = await fetch(`${base}/api/tasks/${task.id}`, {
        method: "PATCH",
        headers,
        body: hugePayload,
      });
      expect(oversizePatch.status).toBe(413);

      // Non-object JSON bodies return 400 (never 500 or 200).
      for (const badJson of ["null", "123", '"hello"', "true", "[1,2]"]) {
        const postRes = await fetch(`${base}/api/tasks`, { method: "POST", headers, body: badJson });
        expect(postRes.status).toBe(400);

        const patchRes = await fetch(`${base}/api/tasks/${task.id}`, { method: "PATCH", headers, body: badJson });
        expect(patchRes.status).toBe(400);

        const remindRes = await fetch(`${base}/api/tasks/${task.id}/remind`, {
          method: "POST",
          headers,
          body: badJson,
        });
        expect(remindRes.status).toBe(400);
      }

      // Malformed % sequences in path params return 400 (never 500).
      const badComplete = await fetch(`${base}/api/tasks/%E0%A4%A/complete`, { method: "POST", headers });
      expect(badComplete.status).toBe(400);

      const badPatch = await fetch(`${base}/api/tasks/%ZZ`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ completed: true }),
      });
      expect(badPatch.status).toBe(400);

      const badDelete = await fetch(`${base}/api/tasks/%ZZ`, { method: "DELETE", headers });
      expect(badDelete.status).toBe(400);

      const badAttachment = await fetch(`${base}/api/tasks/%ZZ/attachment`, { method: "GET", headers });
      expect(badAttachment.status).toBe(400);
    } finally {
      await new Promise<void>((resolveClose) => server.close(() => resolveClose()));
    }
  });

  it("enforces 10 MiB limits on attachments and /api/custd/*, validates string fields, and returns 404 on concurrent delete", async () => {
    const fake = new FakeCustd({ audience: "starter-api" });
    const baseStore = new MemoryTaskStore();
    let failSetAttachment = false;
    const store: MemoryTaskStore = Object.assign(Object.create(Object.getPrototypeOf(baseStore)), baseStore, {
      async setAttachment(orgId: string, taskId: string, fileId: string, filename: string) {
        if (failSetAttachment) return null;
        return baseStore.setAttachment(orgId, taskId, fileId, filename);
      },
    });
    const server = createServer(createTaskHandler(clientOf(fake), store));
    await new Promise<void>((resolveListen) => server.listen(0, "127.0.0.1", resolveListen));
    const { port } = server.address() as AddressInfo;
    const base = `http://127.0.0.1:${port}`;
    const adminToken = fake.mintToken({
      subject: "user-alpha",
      organisationId: "org-alpha",
      role: "administrator",
      roles: ["administrator"],
    });
    const jsonHeaders = { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" };

    try {
      const createRes = await fetch(`${base}/api/tasks`, {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({ title: "Hardening task" }),
      });
      expect(createRes.status).toBe(201);
      const { task } = (await createRes.json()) as { task: Task };

      // 1. Attachment > 1 MiB (e.g. 1.5 MiB) succeeds (both raw and base64 JSON).
      const mediumBytes = Buffer.alloc(1536 * 1024, 0x61);
      const rawOk = await fetch(`${base}/api/tasks/${task.id}/attachment`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/octet-stream",
          "X-Filename": "medium.bin",
        },
        body: mediumBytes,
      });
      expect(rawOk.status).toBe(200);

      const jsonOk = await fetch(`${base}/api/tasks/${task.id}/attachment`, {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({
          filename: "medium-b64.bin",
          contentType: "application/octet-stream",
          contentBase64: mediumBytes.toString("base64"),
        }),
      });
      expect(jsonOk.status).toBe(200);

      // 2. Attachment > 10 MiB returns 413.
      const oversizeRaw = await fetch(`${base}/api/tasks/${task.id}/attachment`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/octet-stream",
          "X-Filename": "too-big.bin",
        },
        body: Buffer.alloc(10 * 1024 * 1024 + 64, 0x62),
      });
      expect(oversizeRaw.status).toBe(413);

      // 3. /api/custd/* accepts > 1 MiB body (up to 10 MiB).
      const bigCsv = `title\n${`${"Task ".repeat(1200)}\n`.repeat(200)}`;
      expect(Buffer.byteLength(bigCsv)).toBeGreaterThan(1024 * 1024);
      const bigImport = await fetch(`${base}/api/custd/csv-imports`, {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({ filename: "big.csv", csvContent: bigCsv }),
      });
      expect(bigImport.status).toBeLessThan(400);

      // 4. Non-string fields return 400 (never coerced with String(...) or 500 TypeError).
      for (const badVal of [null, 123, true, {}, []]) {
        const postBad = await fetch(`${base}/api/tasks`, {
          method: "POST",
          headers: jsonHeaders,
          body: JSON.stringify({ title: badVal }),
        });
        expect(postBad.status).toBe(400);

        const patchBad = await fetch(`${base}/api/tasks/${task.id}`, {
          method: "PATCH",
          headers: jsonHeaders,
          body: JSON.stringify({ title: badVal }),
        });
        expect(patchBad.status).toBe(400);

        const remindBad = await fetch(`${base}/api/tasks/${task.id}/remind`, {
          method: "POST",
          headers: jsonHeaders,
          body: JSON.stringify({ recipientEmail: badVal }),
        });
        expect(remindBad.status).toBe(400);

        const notifyBad = await fetch(`${base}/api/tasks/${task.id}/notify`, {
          method: "POST",
          headers: jsonHeaders,
          body: JSON.stringify({ recipientEmail: badVal }),
        });
        expect(notifyBad.status).toBe(400);
      }

      const badFilename = await fetch(`${base}/api/tasks/${task.id}/attachment`, {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({
          filename: 123,
          contentBase64: Buffer.from("ok").toString("base64"),
        }),
      });
      expect(badFilename.status).toBe(400);

      const badContentType = await fetch(`${base}/api/tasks/${task.id}/attachment`, {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({
          contentType: { mime: "text/plain" },
          contentBase64: Buffer.from("ok").toString("base64"),
        }),
      });
      expect(badContentType.status).toBe(400);

      // 5. Concurrent deletion between get() and setAttachment() returns 404.
      failSetAttachment = true;
      const concurrentRes = await fetch(`${base}/api/tasks/${task.id}/attachment`, {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({
          filename: "race.txt",
          contentBase64: Buffer.from("race").toString("base64"),
        }),
      });
      failSetAttachment = false;
      expect(concurrentRes.status).toBe(404);
      expect(await concurrentRes.json()).toEqual({ error: "not_found" });
    } finally {
      await new Promise<void>((resolveClose) => server.close(() => resolveClose()));
    }
  });

  it("runs daily digest across organisations and supports --digest and --run-digest flags", async () => {
    const fake = new FakeCustd({ audience: "starter-api" });
    const store = new MemoryTaskStore();
    const now = new Date().toISOString();
    await store.create({ id: "t1", organisationId: "org-alpha", title: "Open 1", completed: false, createdBy: "u1", createdAt: now, updatedAt: now });
    await store.create({ id: "t2", organisationId: "org-alpha", title: "Done 1", completed: true, createdBy: "u1", createdAt: now, updatedAt: now });
    await store.create({ id: "t3", organisationId: "org-beta", title: "Open 2", completed: false, createdBy: "u2", createdAt: now, updatedAt: now });

    expect(hasDigestFlag(["node", "dist/server.js", "--digest"])).toBe(true);
    expect(hasDigestFlag(["node", "dist/server.js", "--run-digest"])).toBe(true);
    expect(hasDigestFlag(["node", "dist/server.js"])).toBe(false);

    const summaryOnly = await runDailyDigest(store);
    expect(summaryOnly).toMatchObject({
      event: "daily_digest",
      storage: "memory",
      totalTasks: 3,
      openTasks: 2,
      completedTasks: 1,
      notified: 0,
      organisations: [
        { organisationId: "org-alpha", openCount: 1, completedCount: 1, totalCount: 2 },
        { organisationId: "org-beta", openCount: 1, completedCount: 0, totalCount: 1 },
      ],
    });

    const withNotify = await runDailyDigest(store, { client: clientOf(fake), recipientEmail: "ops@alpha.test" });
    expect(withNotify.notified).toBe(1);
  });

  const testDbUrl = process.env.TEST_DATABASE_URL?.trim();
  it.skipIf(!testDbUrl)("persists tasks in PostgreSQL with organisation isolation", async () => {
    const pool = new pg.Pool({ connectionString: testDbUrl });
    const migration = await readFile(resolve(here, "../../../migrations/001_tasks.sql"), "utf8");
    await pool.query(migration);
    await pool.end();

    const store = await PostgresTaskStore.connect(testDbUrl!);
    const taskId = `task-pg-node-${Date.now()}`;
    try {
      const now = new Date().toISOString();
      const created = await store.create({
        id: taskId,
        organisationId: "org-pg-node-a",
        title: "Persist from Node",
        completed: false,
        createdBy: "user-node",
        createdAt: now,
        updatedAt: now,
      });
      expect(created.id).toBe(taskId);

      const updated = await store.update("org-pg-node-a", taskId, { completed: true, title: "Updated from Node" });
      expect(updated?.completed).toBe(true);
      expect(updated?.title).toBe("Updated from Node");

      expect(await store.get("org-pg-node-b", taskId)).toBeNull();
      expect(await store.update("org-pg-node-b", taskId, { completed: false })).toBeNull();

      const attached = await store.setAttachment("org-pg-node-a", taskId, "file-node-1", "spec.txt");
      expect(attached?.attachmentFileId).toBe("file-node-1");
      expect(attached?.attachmentFilename).toBe("spec.txt");

      const imported = { ...created, id: "task-import-pg-node-1", title: "Imported" };
      await store.createMissing([imported]);
      await store.createMissing([imported]);
      await store.deleteImported("org-pg-node-b", "pg-node");
      expect((await store.get("org-pg-node-a", imported.id))?.title).toBe("Imported");
      await store.deleteImported("org-pg-node-a", "pg-node");
      expect(await store.get("org-pg-node-a", imported.id)).toBeNull();
    } finally {
      await store.delete("org-pg-node-a", taskId);
      await store.close();
    }
  });
});
