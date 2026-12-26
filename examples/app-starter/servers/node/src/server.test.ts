import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CustdClient } from "@haakco/custd-sdk";
import { FakeCustd } from "@haakco/custd-sdk/testing";
import pg from "pg";
import { describe, expect, it } from "vitest";
import { createTaskHandler, MemoryTaskStore, PostgresTaskStore, type Task } from "./server.js";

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
