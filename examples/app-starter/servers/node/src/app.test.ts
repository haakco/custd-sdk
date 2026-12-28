import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { CustdClient } from "@haakco/custd-sdk";
import { FakeCustd } from "@haakco/custd-sdk/testing";
import { afterEach, beforeEach, expect, it } from "vitest";
import { createApp } from "./app.js";
import { runDailyDigest } from "./digest.js";
import { MemoryTaskStore } from "./memory-store.js";

// A fake Custd and the memory store, so these tests need no network and no database.
let fake: FakeCustd;
let store: MemoryTaskStore;
let server: Server;

beforeEach(async () => {
  fake = new FakeCustd({ audience: "starter-api" });
  store = new MemoryTaskStore();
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
  server = createServer(createApp(client, store));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
});

afterEach(() => {
  server.closeAllConnections();
  server.close();
});

const signIn = (organisationId: string, role = "member") =>
  fake.mintToken({ subject: "user-1", organisationId, role, roles: [role] });

function request(token: string, method: string, path: string, body?: string): Promise<Response> {
  const { port } = server.address() as AddressInfo;
  return fetch(`http://127.0.0.1:${port}${path}`, { method, body, headers: { authorization: `Bearer ${token}` } });
}

it("keeps tasks inside one organisation", async () => {
  const alpha = signIn("org-alpha");
  expect((await request(alpha, "POST", "/api/tasks", '{"title":"Ship it"}')).status).toBe(201);
  expect(await (await request(alpha, "GET", "/api/tasks")).json()).toMatchObject({ tasks: [{ title: "Ship it" }] });
  expect(await (await request(signIn("org-beta"), "GET", "/api/tasks")).json()).toEqual({ tasks: [] });
});

it.each([
  ["no sign-in", false, "GET", "/api/tasks", undefined, 401],
  ["unknown path", true, "GET", "/api/unknown", undefined, 404],
  ["blank title", true, "POST", "/api/tasks", '{"title":" "}', 400],
  ["not an object", true, "POST", "/api/tasks", "[]", 400],
  ["member deletes", true, "DELETE", "/api/tasks/task-1", undefined, 403],
])("refuses: %s", async (_name, signedIn, method, path, body, status) => {
  expect((await request(signedIn ? signIn("org-alpha") : "", method, path, body)).status).toBe(status);
});

it("counts tasks in the daily digest", async () => {
  const now = new Date().toISOString();
  const task = { organisationId: "org-alpha", title: "T", createdBy: "user-1", createdAt: now, updatedAt: now };
  await store.create({ ...task, id: "task-1", completed: false });
  await store.create({ ...task, id: "task-2", completed: true });
  expect(await runDailyDigest(store)).toMatchObject({ totalTasks: 2, openTasks: 1, completedTasks: 1, notified: 0 });
});
