// The HTTP contract every starter server keeps, run against one server:
//
//   CONTRACT_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/postgres STARTER_SERVER=go npm test
//
// The commands come from servers/<language>/custd.yaml, so this also proves what Custd hosting will run.
import assert from "node:assert/strict";
import { generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { after, before, describe, test } from "node:test";
import { loadManifest, run, serve } from "./app.mjs";
import { startCustd } from "./custd.mjs";
import { startPostgres } from "./postgres.mjs";

const MiB = 1024 * 1024;
const language = process.env.STARTER_SERVER;
const databaseUrl = process.env.CONTRACT_DATABASE_URL;
if (!language || !databaseUrl) throw new Error("Set STARTER_SERVER and CONTRACT_DATABASE_URL.");

// PHP receives a whole POST body before any app code runs, so the web server in front of Laravel bounds it.
const phpReadsPostFirst = language === "laravel" && "PHP reads a POST body before the app starts";

const manifest = loadManifest(language);
const migrate = manifest.database.migrationCommand;
const digest = manifest.server.schedules[0].command;

let custd;
let database;
let app;
let env;
let admin;
let member;
let outsider;

// Stands in for the key Custd signs visitor addresses with.
const visitorKeys = generateKeyPairSync("ed25519");
const visitorPublicKey = Buffer.from(visitorKeys.publicKey.export({ format: "jwk" }).x, "base64url").toString("base64");

function signedVisitor(address, signedAt = Math.floor(Date.now() / 1000)) {
  const message = ["custd-visitor-address-v1", custd.env.CUSTD_ENVIRONMENT_ID, signedAt, address].join("\n");
  const signature = sign(null, Buffer.from(message), visitorKeys.privateKey).toString("hex");
  return `t=${signedAt},ip=${address},v1=${signature}`;
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const call = (method, url, options) => app.request(method, url, { token: admin, ...options });

async function createTask(title = "Pack boxes", token = admin) {
  const created = await call("POST", "/api/tasks", { token, body: { title } });
  assert.equal(created.status, 201, created.text);
  return created.json.task;
}

const attach = (id, body, { name = "notes.txt", type = "text/plain", token = admin } = {}) =>
  call("PUT", `/api/tasks/${id}/attachment`, {
    token,
    body,
    headers: { "content-type": type, "x-filename": encodeURIComponent(name) },
  });

function assertError(answer, status, code, label = "") {
  assert.equal(answer.status, status, `${label} ${answer.text}`);
  assert.deepEqual(answer.json, { error: code }, label);
}

/** The suite's own tokens outlive no test: the fake's last a few minutes. */
function mintTokens() {
  admin = custd.token("user-admin", "org-a", "administrator");
  member = custd.token("user-member", "org-a", "member");
  outsider = custd.token("user-outsider", "org-b", "administrator");
}

before(async () => {
  for (const command of [manifest.server.installCommand, manifest.server.buildCommand]) {
    if (!command?.length || process.env.CONTRACT_SKIP_BUILD) continue;
    const built = await run(manifest, command);
    assert.equal(built.code, 0, `${command.join(" ")}\n${built.output}`);
  }
  custd = await startCustd();
  database = await startPostgres(databaseUrl, `starter_${language}_${randomBytes(4).toString("hex")}`);
  env = {
    ...custd.env,
    DATABASE_URL: database.url,
    CUSTD_VISITOR_PUBLIC_KEY: visitorPublicKey,
    CUSTD_TRUSTED_PROXY_CIDRS: "127.0.0.1/32,10.0.0.0/8",
  };
}, { timeout: 15 * 60_000 }); // A first Rust build compiles everything.

after(async () => {
  app?.kill();
  await database?.close();
  custd?.close();
});

describe(`${language}: database`, () => {
  test("refuses a database whose certificate it cannot verify", async () => {
    for (const url of [database.wrongHostUrl, database.untrustedUrl]) {
      assert.notEqual((await run(manifest, migrate, { ...env, DATABASE_URL: url })).code, 0);
    }
    const { rows } = await database.db.query("SELECT to_regclass('tasks') AS tasks");
    assert.equal(rows[0].tasks, null);
  });

  test("migrates once when several releases start together, and again changes nothing", async () => {
    const runs = await Promise.all([1, 2, 3, 4].map(() => run(manifest, migrate, env)));
    for (const { code, output } of runs) assert.equal(code, 0, output);
    await database.db.query(
      "INSERT INTO tasks (id, organisation_id, title, created_by, created_at, updated_at) VALUES ('kept', 'org-kept', 'Kept', 'u', now(), now())",
    );
    const again = await run(manifest, migrate, env);
    assert.equal(again.code, 0, again.output);
    assert.equal((await database.db.query("DELETE FROM tasks WHERE id = 'kept'")).rowCount, 1);
  });

  test("fails the release when the migration cannot run", async () => {
    const failed = await run(manifest, migrate, { ...env, DATABASE_URL: database.url.replace(/\/starter_\w+/, "/missing") });
    assert.notEqual(failed.code, 0);
  });
});

describe(`${language}: requests`, () => {
  before(async () => {
    app = await serve(manifest, env);
    mintTokens();
  });

  test("reports health without a token", async () => {
    assert.deepEqual((await app.request("GET", "/healthz")).json, { ok: true, storage: "postgres" });
  });

  test("needs a valid token on every API path", async () => {
    for (const token of [undefined, "not-a-token"]) {
      for (const [method, url] of [
        ["GET", "/api/me"],
        ["GET", "/api/tasks"],
        ["POST", "/api/tasks"],
        ["PUT", "/api/tasks/x/attachment"],
        ["GET", "/api/unknown"],
      ]) {
        assertError(await app.request(method, url, { token }), 401, "unauthorized", `${method} ${url}`);
      }
      assert.equal((await app.request("GET", "/api/custd/me/organisations", { token })).status, 401);
    }
    const lowercase = await app.request("GET", "/api/tasks", { headers: { authorization: `bearer ${admin}` } });
    assert.equal(lowercase.status, 200);
  });

  test("accepts a sign-in from the app's command line tool, and no other audience", async () => {
    const native = custd.token("user-admin", "org-a", "administrator", "starter-native-api");
    const other = custd.token("user-admin", "org-a", "administrator", "another-api");
    assert.equal((await app.request("GET", "/api/me", { token: native })).json?.subject, "user-admin");
    // The fake Custd has no answer for this screen, so anything but 401 means the gateway took the token.
    assert.notEqual((await app.request("GET", "/api/custd/me/organisations", { token: native })).status, 401);
    for (const url of ["/api/me", "/api/custd/me/organisations"]) {
      assert.equal((await app.request("GET", url, { token: other })).status, 401, url);
    }
  });

  test("answers who is signed in", async () => {
    assert.deepEqual((await call("GET", "/api/me")).json, {
      subject: "user-admin",
      organisationId: "org-a",
      role: "administrator",
      roles: ["administrator"],
    });
  });

  test("creates, lists, changes, completes and deletes a task", async () => {
    const first = await createTask("  Café ☕  ");
    assert.equal(first.title, "Café ☕");
    assert.equal(first.organisationId, "org-a");
    assert.equal(first.createdBy, "user-admin");
    assert.equal(first.completed, false);
    assert.match(first.createdAt, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/);
    await wait(5);
    const second = await createTask("Second");
    const list = (await call("GET", "/api/tasks")).json.tasks;
    assert.deepEqual(list.map((task) => task.id), [second.id, first.id]);
    assert.deepEqual(list[1], first);

    const renamed = await call("PATCH", `/api/tasks/${first.id}`, { body: { title: " Renamed " } });
    assert.equal(renamed.json.task.title, "Renamed");
    assert.equal(renamed.json.task.completed, false);
    const done = await call("PATCH", `/api/tasks/${first.id}`, { body: { completed: true } });
    assert.equal(done.json.task.title, "Renamed");
    assert.equal(done.json.task.completed, true);
    assert.equal((await call("POST", `/api/tasks/${first.id}/complete`)).json.task.completed, false);

    for (const { id } of [first, second]) {
      const deleted = await call("DELETE", `/api/tasks/${id}`);
      assert.equal(deleted.status, 204);
      assert.equal(deleted.text, "");
      assertError(await call("DELETE", `/api/tasks/${id}`), 404, "not_found");
    }
    assert.deepEqual((await call("GET", "/api/tasks")).json, { tasks: [] });
  });

  test("refuses a body it cannot use, with the same code everywhere", async () => {
    const { id } = await createTask();
    const task = `/api/tasks/${id}`;
    for (const [method, url] of [["POST", "/api/tasks"], ["PATCH", task], ["POST", `${task}/notify`]]) {
      for (const body of ["", "{", "[]", "null", "5", '"text"', '{"title":"x"} trailing']) {
        const answer = await call(method, url, { body, headers: { "content-type": "application/json" } });
        assertError(answer, 400, "invalid_json", `${method} ${url} ${body}`);
      }
    }
    for (const [body, code] of [
      [{}, "title_required"],
      [{ title: " " }, "title_required"],
      [{ title: null }, "invalid_title"],
      [{ title: 5 }, "invalid_title"],
      [{ title: ["x"] }, "invalid_title"],
      [{ title: "a\0b" }, "invalid_title"],
    ]) {
      assertError(await call("POST", "/api/tasks", { body }), 400, code, JSON.stringify(body));
      if ("title" in body) assertError(await call("PATCH", task, { body }), 400, code, JSON.stringify(body));
    }
    for (const completed of ["yes", 1, null]) {
      assertError(await call("PATCH", task, { body: { completed } }), 400, "invalid_completed");
    }
    // Half of a surrogate pair is legal JSON and not legal text.
    const broken = await call("POST", "/api/tasks", { body: '{"title":"\\ud800"}' });
    assert.ok([201, 400].includes(broken.status), broken.text);
    // A title belongs in the body. The query string ends up in access logs.
    const query = await call("POST", "/api/tasks?title=fromquery", { body: {} });
    assertError(query, 400, "title_required");
    assert.equal((await call("PATCH", task, { body: {} })).json.task.title, "Pack boxes");
  });

  test("answers 404 for a path or method it does not have", async () => {
    const { id } = await createTask();
    for (const [method, url] of [
      ["GET", "/api/unknown"],
      ["PUT", "/api/tasks"],
      ["GET", `/api/tasks/${id}`],
      ["POST", `/api/tasks/${id}/remind`],
      ["POST", `/api/tasks/${id}/attachment`],
      ["POST", "/api/tasks/missing/complete"],
      ["POST", "/api/tasks/a%00b/complete"],
      ["POST", "/api/tasks/a%2Fb/complete"],
    ]) {
      assertError(await call(method, url), 404, "not_found", `${method} ${url}`);
    }
    const malformed = await call("POST", "/api/tasks/%zz/complete");
    assert.ok([400, 404].includes(malformed.status), malformed.text);
  });

  test("limits a JSON body to 1 MiB, however it is sent", async () => {
    const tooLong = JSON.stringify({ title: "a".repeat(MiB + 1) });
    for (const body of [tooLong, [tooLong]]) {
      assertError(await call("POST", "/api/tasks", { body }), 413, "payload_too_large");
    }
    const chunked = await call("POST", "/api/tasks", { body: ['{"title":', '"In chunks"}'] });
    assert.equal(chunked.json.task.title, "In chunks");
  });

  test("keeps each organisation's tasks to itself", async () => {
    const { id } = await createTask("Private");
    const task = `/api/tasks/${id}`;
    const { tasks } = (await call("GET", "/api/tasks", { token: outsider })).json;
    assert.deepEqual(tasks, []);
    for (const [method, url, body] of [
      ["PATCH", task, { title: "Taken" }],
      ["POST", `${task}/complete`],
      ["DELETE", task],
      ["PUT", `${task}/attachment`, "file"],
      ["GET", `${task}/attachment`],
      ["POST", `${task}/notify`, { recipientEmail: "a@b.test" }],
    ]) {
      assertError(await call(method, url, { token: outsider, body }), 404, "not_found", `${method} ${url}`);
    }
  });

  test("lets only administrators delete and send reminders", async () => {
    const { id } = await createTask("Shared", member);
    assertError(await call("DELETE", `/api/tasks/${id}`, { token: member }), 403, "administrator_required");
    const body = { recipientEmail: "a@b.test" };
    assertError(await call("POST", `/api/tasks/${id}/notify`, { token: member, body }), 403, "administrator_required");
  });

  test("stores any file unchanged under its own name", async () => {
    const { id } = await createTask();
    assertError(await call("GET", `/api/tasks/${id}/attachment`), 404, "not_found");
    for (const [name, type, content] of [
      ["data.json", "application/json", '{"a": 1}'],
      ["résumé 履歴書 ☕ 100%.txt", "text/plain", "text"],
      ["form.txt", "application/x-www-form-urlencoded", "a=b&c=d"],
      ["raw.bin", "application/octet-stream", Buffer.from([0, 255, 13, 10, 128])],
    ]) {
      const stored = await attach(id, content, { name, type });
      assert.equal(stored.status, 200, `${name}: ${stored.text}`);
      assert.equal(stored.json.task.attachmentFilename, name);
      const { downloadUrl } = (await call("GET", `/api/tasks/${id}/attachment`)).json;
      const downloaded = await fetch(new URL(downloadUrl, custd.origin));
      assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()), Buffer.from(content), name);
    }
    const chunked = await attach(id, ["hello ", "world"]);
    assert.equal(chunked.status, 200, chunked.text);
    const { downloadUrl } = (await call("GET", `/api/tasks/${id}/attachment`)).json;
    assert.equal(await (await fetch(new URL(downloadUrl, custd.origin))).text(), "hello world");

    const unnamed = await call("PUT", `/api/tasks/${id}/attachment`, { body: "x" });
    assert.equal(unnamed.json.task.attachmentFilename, "attachment.bin");
    assertError(await attach(id, ""), 400, "invalid_attachment");
    for (const bad of ["%FF", "a%00b", "a%0D%0Ab"]) {
      const answer = await call("PUT", `/api/tasks/${id}/attachment`, { body: "x", headers: { "x-filename": bad } });
      assertError(answer, 400, "invalid_filename", bad);
    }
  });

  test("accepts a 10 MiB file and refuses a larger one", async () => {
    const { id } = await createTask();
    const largest = await attach(id, Buffer.alloc(10 * MiB, 1), { type: "application/pdf" });
    assert.equal(largest.status, 200, largest.text);
    for (const body of [Buffer.alloc(10 * MiB + 1), [Buffer.alloc(10 * MiB + 1)]]) {
      // The server may hang up on a body it has already refused.
      const answer = await attach(id, body).catch((error) => error);
      if (answer.status) assertError(answer, 413, "payload_too_large");
      else assert.match(String(answer.code), /ECONNRESET|EPIPE/);
    }
  });

  test("sends a reminder every time it is asked", async () => {
    const { id } = await createTask("Water plants");
    const notify = () => call("POST", `/api/tasks/${id}/notify`, { body: { recipientEmail: " a@b.test " } });
    const before = custd.sentReminders().length;
    for (const answer of [await notify(), await notify()]) {
      assert.equal(answer.status, 202, answer.text);
      assert.deepEqual(Object.keys(answer.json).sort(), ["notificationId", "status"]);
    }
    const sent = custd.sentReminders().slice(before);
    assert.equal(sent.length, 2);
    assert.equal(sent[0].recipientEmail, "a@b.test");
    assert.equal(sent[0].title, "Reminder: Water plants");
    assert.notEqual(sent[0].sourceKey, sent[1].sourceKey);
    for (const body of [{}, { recipientEmail: " " }, { recipientEmail: 5 }]) {
      assertError(await call("POST", `/api/tasks/${id}/notify`, { body }), 400, "recipient_email_required");
    }
  });

  test("shortens a long title in a reminder, without splitting a character", async () => {
    const { id } = await createTask(`ab${"😀".repeat(5000)}`);
    const answer = await call("POST", `/api/tasks/${id}/notify`, { body: { recipientEmail: "a@b.test" } });
    assert.equal(answer.status, 202, answer.text);
    // Custd refuses a title over 255 bytes and a body over 8000.
    const sent = custd.sentReminders().at(-1);
    assert.equal(sent.title, `Reminder: ab${"😀".repeat(60)}`);
    assert.ok(Buffer.byteLength(sent.body) <= 8000, `${Buffer.byteLength(sent.body)} bytes`);
  });

  test("turns imported rows into tasks once, and undo removes them", async () => {
    const token = custd.token("user-importer", "org-import", "member");
    const custdCall = (path, body) => call("POST", `/api/custd/csv-imports${path}`, { token, body });
    const titles = async () =>
      (await call("GET", "/api/tasks", { token })).json.tasks.map((task) => task.title).sort();
    const csvContent = "title\nPack boxes\nCall the bank\n";
    const { importId } = (await custdCall("", { filename: "t.csv", csvContent })).json;
    for (let time = 0; time < 2; time += 1) {
      const committed = await custdCall(`/${importId}/commit`, { skipInvalid: true });
      assert.equal(committed.status, 200, committed.text);
    }
    assert.deepEqual(await titles(), ["Call the bank", "Pack boxes"]);
    assert.equal((await custdCall(`/${importId}/undo`, {})).status, 200);
    assert.deepEqual(await titles(), []);
  });
});

describe(`${language}: under pressure`, () => {
  before(mintTokens);

  test("refuses a stranger before reading the body", async () => {
    const { id } = await createTask();
    const paths = [["PUT", `/api/tasks/${id}/attachment`]];
    if (!phpReadsPostFirst) paths.push(["POST", "/api/tasks"], ["POST", "/api/custd/csv-imports"]);
    for (const [method, url] of paths) {
      const upload = app.promiseBody(method, url);
      const status = await upload.status;
      upload.close();
      assert.equal(status, 401, `${method} ${url}`);
    }
  });

  test("stays up while many clients stall", { skip: phpReadsPostFirst }, async () => {
    const stalled = [undefined, admin].flatMap((token) =>
      Array.from({ length: 40 }, () => app.promiseBody("POST", "/api/tasks", { token })),
    );
    await wait(500);
    const health = await app.request("GET", "/healthz", { timeoutMs: 2000 });
    const list = await call("GET", "/api/tasks", { timeoutMs: 2000 });
    for (const upload of stalled) upload.close();
    assert.equal(health.status, 200);
    assert.equal(list.status, 200);
  });

  test("answers others while Custd or one task's row is slow", async () => {
    const [slow, locked] = [await createTask("Slow"), await createTask("Locked")];
    const body = { recipientEmail: "a@b.test" };
    const holder = await database.db.connect();
    custd.controls.delayMs = 2500;
    try {
      const reminders = [1, 2, 3].map(() => call("POST", `/api/tasks/${slow.id}/notify`, { body }));
      await holder.query("BEGIN");
      await holder.query("SELECT * FROM tasks WHERE id = $1 FOR UPDATE", [locked.id]);
      const toggled = call("POST", `/api/tasks/${locked.id}/complete`);
      await wait(200);
      const started = Date.now();
      assert.equal((await app.request("GET", "/healthz")).status, 200);
      assert.equal((await call("GET", "/api/tasks")).status, 200);
      assert.ok(Date.now() - started < 1000, `waited ${Date.now() - started} ms`);
      await holder.query("COMMIT");
      assert.equal((await toggled).status, 200);
      for (const reminder of reminders) assert.equal((await reminder).status, 202);
    } finally {
      custd.controls.delayMs = 0;
      holder.release(true);
    }
  });

  test("keeps both changes when two people edit one task", async () => {
    const { id } = await createTask("Before");
    const other = await database.db.connect();
    await other.query("BEGIN");
    await other.query("UPDATE tasks SET completed = true WHERE id = $1", [id]);
    const renamed = call("PATCH", `/api/tasks/${id}`, { body: { title: "After" } });
    await wait(400);
    await other.query("COMMIT");
    other.release();
    const { task } = (await renamed).json;
    assert.equal(task.title, "After");
    assert.equal(task.completed, true);
  });

  test("never repeats a change whose reply was lost", async () => {
    const { id } = await createTask();
    database.loseNextUpdateReply();
    const answer = await call("POST", `/api/tasks/${id}/complete`);
    const { rows } = await database.db.query("SELECT completed FROM tasks WHERE id = $1", [id]);
    assert.equal(rows[0].completed, true, "the change was applied more than once");
    assertError(answer, 500, "internal_error");
    assert.equal((await call("GET", "/api/tasks")).status, 200);
  });

  test("survives the database closing its connections", async () => {
    await Promise.all(Array.from({ length: 6 }, () => call("GET", "/api/tasks")));
    await database.dropConnections();
    await wait(500);
    assert.ok(app.running(), app.log());
    let status = 0;
    for (let attempt = 0; attempt < 12 && status !== 200; attempt += 1) {
      status = (await call("GET", "/api/tasks")).status;
    }
    assert.equal(status, 200);
  });

  test("logs why a request failed, without personal data", async () => {
    const { id } = await createTask("Confidential title");
    const body = { recipientEmail: "private@person.test" };
    let seen = app.log().length;
    custd.controls.failNotify = true;
    const refused = await call("POST", `/api/tasks/${id}/notify`, { body });
    custd.controls.failNotify = false;
    assertError(refused, 502, "notify_failed");
    await wait(100);
    assert.match(app.log().slice(seen), new RegExp(`POST.*/api/tasks/${id}/notify`));

    seen = app.log().length;
    await database.db.query("ALTER TABLE tasks RENAME TO tasks_away");
    const failed = await call("GET", "/api/tasks");
    await database.db.query("ALTER TABLE tasks_away RENAME TO tasks");
    assertError(failed, 500, "internal_error");
    await wait(100);
    assert.match(app.log().slice(seen), /GET.*\/api\/tasks.*tasks/s);
    for (const secret of ["private@person.test", "Confidential title", admin]) {
      assert.ok(!app.log().includes(secret), `the log contains ${secret}`);
    }
  });

  test("finishes the request in hand when it is told to stop", async () => {
    const { id } = await createTask();
    custd.controls.delayMs = 1500;
    const inHand = call("POST", `/api/tasks/${id}/notify`, { body: { recipientEmail: "a@b.test" } });
    await wait(500);
    const started = Date.now();
    app.stop();
    const answer = await inHand;
    custd.controls.delayMs = 0;
    assert.equal(answer.status, 202, answer.text);
    assert.equal(await app.exited, 0, app.log());
    assert.ok(Date.now() - started < 8000, `took ${Date.now() - started} ms`);
  });

  test("stops within its limit when a client never finishes", { skip: phpReadsPostFirst }, async () => {
    app = await serve(manifest, env);
    const stalled = app.promiseBody("POST", "/api/tasks", { token: admin, waitMs: 60_000 });
    await wait(300);
    const started = Date.now();
    app.stop();
    await app.exited;
    stalled.close();
    assert.ok(Date.now() - started < 15_000, `took ${Date.now() - started} ms`);
  });
});

describe(`${language}: daily digest`, () => {
  const recipient = { DIGEST_RECIPIENT_EMAIL: "ops@example.test" };

  before(async () => {
    await database.db.query("TRUNCATE tasks");
    await database.db.query(`
      INSERT INTO tasks (id, organisation_id, title, completed, created_by, created_at, updated_at)
      SELECT 'digest-' || n, CASE WHEN n = 4 THEN 'org-b' ELSE 'org-a' END, 'T', n = 3, 'u', now(), now()
      FROM generate_series(1, 4) AS n`);
  });

  test("counts tasks for each organisation", async () => {
    const { code, output, stdout } = await run(manifest, digest, env);
    assert.equal(code, 0, output);
    const { generatedAt, ...report } = JSON.parse(stdout.trim().split("\n").at(-1));
    assert.ok(Date.parse(generatedAt));
    assert.deepEqual(report, {
      event: "daily_digest",
      storage: "postgres",
      organisations: [
        { organisationId: "org-a", openCount: 2, completedCount: 1, totalCount: 3 },
        { organisationId: "org-b", openCount: 1, completedCount: 0, totalCount: 1 },
      ],
      totalTasks: 4,
      openTasks: 3,
      completedTasks: 1,
      notified: 0,
    });
  });

  test("sends again when it runs again with new counts", async () => {
    const before = custd.sentReminders().length;
    for (const completed of [false, true]) {
      await database.db.query("UPDATE tasks SET completed = $1 WHERE id = 'digest-4'", [completed]);
      const { code, output } = await run(manifest, digest, { ...env, ...recipient });
      assert.equal(code, 0, output);
    }
    const [first, second] = custd.sentReminders().slice(before);
    assert.equal(first.recipientEmail, "ops@example.test");
    assert.notEqual(first.sourceKey, second.sourceKey);
  });

  test("fails the job when it cannot count or send", async () => {
    const down = await run(manifest, digest, { ...env, DATABASE_URL: database.untrustedUrl });
    assert.notEqual(down.code, 0, down.output);
    custd.controls.failNotify = true;
    const unsent = await run(manifest, digest, { ...env, ...recipient });
    custd.controls.failNotify = false;
    assert.notEqual(unsent.code, 0, unsent.output);
  });
});

describe(`${language}: visitor address`, () => {
  before(async () => {
    app = await serve(manifest, env);
  });
  after(async () => {
    app.stop();
    await app.exited;
  });

  const visitor = async (headers) => {
    const answer = await app.request("GET", "/api/visitor", { headers });
    assert.equal(answer.status, 200, answer.text);
    return answer.json;
  };
  const forwardedFor = "198.51.100.7, 203.0.113.9, 10.0.0.2";

  test("reads the address both ways, preferring the signed one", async () => {
    const headers = { "x-custd-visitor-address": signedVisitor("192.0.2.44"), "x-forwarded-for": forwardedFor };
    assert.deepEqual(await visitor(headers), { address: "192.0.2.44", signed: "192.0.2.44", forwarded: "203.0.113.9" });
  });

  test("ignores a header Custd did not sign, and an old one", async () => {
    const forged = signedVisitor("192.0.2.44").replace("ip=192.0.2.44", "ip=192.0.2.45");
    const old = signedVisitor("192.0.2.44", Math.floor(Date.now() / 1000) - 3600);
    for (const header of [forged, old]) {
      const answer = await visitor({ "x-custd-visitor-address": header, "x-forwarded-for": forwardedFor });
      assert.deepEqual(answer, { address: "203.0.113.9", signed: null, forwarded: "203.0.113.9" });
    }
  });

  test("answers null when it cannot tell", async () => {
    assert.deepEqual(await visitor({}), { address: null, signed: null, forwarded: null });
  });
});
