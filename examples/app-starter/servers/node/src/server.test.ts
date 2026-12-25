import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { CustdClient } from "@haakco/custd-sdk";
import { FakeCustd } from "@haakco/custd-sdk/testing";
import { describe, expect, it } from "vitest";
import { createTaskHandler, MemoryTaskStore, type Task } from "./server.js";

describe("Node starter server with FakeCustd", () => {
  it("verifies tokens, isolates organisations, uploads files, and sends reminders", async () => {
    const fake = new FakeCustd({ audience: "starter-api" });
    const client = CustdClient.fromEnvironment(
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

    const server = createServer(createTaskHandler(client, new MemoryTaskStore()));
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    const base = `http://127.0.0.1:${port}`;

    try {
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
      const task = (await createRes.json()) as Task;

      const uploadRes = await fetch(`${base}/api/tasks/${task.id}/attachment`, {
        method: "POST",
        headers: { Authorization: `Bearer ${adminA}`, "Content-Type": "text/plain", "X-Filename": "notes.txt" },
        body: "review notes",
      });
      expect(uploadRes.status).toBe(200);

      const notifyRes = await fetch(`${base}/api/tasks/${task.id}/notify`, {
        method: "POST",
        headers: { Authorization: `Bearer ${adminA}`, "Content-Type": "application/json" },
        body: JSON.stringify({ recipientEmail: "ops@alpha.test" }),
      });
      expect(notifyRes.status).toBe(202);
      expect(fake.sentNotifications).toHaveLength(1);

      const listB = await fetch(`${base}/api/tasks`, { headers: { Authorization: `Bearer ${memberB}` } });
      expect(((await listB.json()) as { tasks: Task[] }).tasks).toHaveLength(0);

      const denied = await fetch(`${base}/api/tasks/${task.id}/notify`, {
        method: "POST",
        headers: { Authorization: `Bearer ${memberB}`, "Content-Type": "application/json" },
        body: JSON.stringify({ recipientEmail: "ops@beta.test" }),
      });
      expect(denied.status).toBe(403);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
