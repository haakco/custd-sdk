#!/usr/bin/env node
/**
 * Runs the whole app on one local address for the browser tests, as `custd.yaml` declares it:
 *   - /.well-known/custd.json and /__auth/* -> sign-in that answers for a few made-up people
 *   - /__custd/*                            -> FakeCustd, the SDK's copy of Custd in memory
 *   - /api/* and /healthz                   -> this app's real server
 *   - everything else                       -> the built web app
 *
 * It installs and builds the server and the web app first. With DATABASE_URL set it migrates and uses that database.
 */

import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, stat, writeFile } from "node:fs/promises";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FakeCustd } from "@haakco/custd-sdk/testing";
import { parse } from "yaml";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HARNESS_HOST = "127.0.0.1";

/** Reads custd.yaml. The SDK's example has one for each of its five servers, and STARTER_SERVER picks one. */
async function loadManifest() {
  const own = path.join(ROOT, "custd.yaml");
  const example = path.join(ROOT, "servers", process.env.STARTER_SERVER || "node", "custd.yaml");
  return parse(await readFile(existsSync(own) ? own : example, "utf8"));
}

const { server: SERVER, web: WEB, database: DATABASE, dev: DEV } = await loadManifest();
const WEB_DIST_DIR = path.join(ROOT, WEB.dir, WEB.distDir || "dist");
const ORIGIN = process.env.STARTER_BASE_URL || `http://${HARNESS_HOST}:${DEV.port}`;
/** STARTER_SERVER_PORT runs the server on another port when something else on this machine has the declared one. */
const SERVER_PORT = Number(process.env.STARTER_SERVER_PORT || SERVER.port);
const AUDIENCE = "starter-app-api";

const PERSONAS = {
  "alpha-admin": {
    subject: "user-alpha-admin",
    organisationId: "org-alpha",
    role: "administrator",
    roles: ["administrator"],
    displayName: "Alpha Admin",
    email: "alpha-admin@example.test",
  },
  "beta-member": {
    subject: "user-beta-member",
    organisationId: "org-beta",
    role: "member",
    roles: ["member"],
    displayName: "Beta Member",
    email: "beta-member@example.test",
  },
};

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
};

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

function sha256Base64Url(input) {
  return createHash("sha256").update(input).digest("base64url");
}

async function readRequestBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

function seedFakeCustd(fake) {
  // Custd's team list gives each member's sign-in address and no name.
  fake.addOrgMember("org-alpha", {
    membershipId: "mem-alpha-admin",
    subject: "user-alpha-admin",
    email: "alpha-admin@example.test",
    emailVerified: true,
    role: "administrator",
    roles: ["administrator"],
    permissions: ["tasks:write", "tasks:delete", "team.manage"],
    joinedAt: "2026-12-01T00:00:00Z",
  });
  fake.addOrgMember("org-alpha", {
    membershipId: "mem-alpha-member",
    subject: "user-alpha-member",
    email: "alpha-member@example.test",
    emailVerified: true,
    role: "member",
    roles: ["member"],
    permissions: ["tasks:write"],
    joinedAt: "2026-12-02T00:00:00Z",
  });
  fake.addOrgMember("org-beta", {
    membershipId: "mem-beta-admin",
    subject: "user-beta-admin",
    email: "beta-admin@example.test",
    emailVerified: true,
    role: "administrator",
    roles: ["administrator"],
    permissions: ["tasks:write", "tasks:delete", "team.manage"],
    joinedAt: "2026-12-01T00:00:00Z",
  });
  fake.addOrgMember("org-beta", {
    membershipId: "mem-beta-member",
    subject: "user-beta-member",
    email: "beta-member@example.test",
    emailVerified: true,
    role: "member",
    roles: ["member"],
    permissions: ["tasks:write"],
    joinedAt: "2026-12-03T00:00:00Z",
  });

  const envId = fake.environmentId;
  const seedJson = (method, relPath, body) =>
    fake.handle({
      method,
      url: `${fake.apiBaseUrl}${relPath}`,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });

  seedJson("PUT", `/api/v1/admin/environments/${envId}/plans/starter`, {
    name: "Starter Plan",
    monthlyPriceCents: 1900,
    currency: "USD",
    features: ["Up to 5 team members", "50 active tasks", "File attachments & email reminders"],
    limits: { seats: 5, tasks: 50 },
  });
  seedJson("PUT", `/api/v1/admin/environments/${envId}/plans/growth`, {
    name: "Growth Plan",
    monthlyPriceCents: 4900,
    currency: "USD",
    features: ["Up to 25 team members", "500 active tasks", "CSV bulk import & undo"],
    limits: { seats: 25, tasks: 500 },
  });
  seedJson("PUT", `/api/v1/admin/environments/${envId}/organisations/org-alpha/plan`, {
    planKey: "starter",
    status: "trialing",
    trialEndsAt: "2027-01-15T00:00:00Z",
    currentPeriodEnd: "2027-01-31T00:00:00Z",
  });
  seedJson("PUT", `/api/v1/admin/environments/${envId}/organisations/org-beta/plan`, {
    planKey: "growth",
    status: "active",
    currentPeriodEnd: "2027-01-31T00:00:00Z",
  });
  seedJson("POST", `/v1/notifications/environments/${envId}/notify`, {
    organisationId: "org-alpha",
    recipientSubject: "user-alpha-admin",
    eventKey: "task.digest",
    title: "Weekly compliance review ready",
    body: "Open tasks are ready for review in your organisation.",
    channels: ["in_app"],
  });
  seedJson("PUT", `/v1/notifications/environments/${envId}/preferences/user-alpha-admin`, {
    channelPrefs: { in_app: true, email: true, sms: false },
    quietHoursEnabled: false,
    quietHoursStart: "22:00",
    quietHoursEnd: "07:00",
    timezone: "UTC",
    locale: "en-US",
  });
}

function start(dir, [program, ...args], env) {
  return spawn(program, args, { cwd: path.join(ROOT, dir), env: { ...process.env, ...env }, stdio: "inherit" });
}

/** Runs a command from custd.yaml to its end, if there is one. */
async function run(dir, command, env) {
  if (!command?.length) return;
  const child = start(dir, command, env);
  const code = await new Promise((resolve, reject) => child.on("error", reject).on("exit", resolve));
  if (code !== 0) throw new Error(`${command.join(" ")} failed in ${dir}`);
}

async function waitForHealthz(url, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  let lastError = "not ready";
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) {
        return await res.json().catch(() => ({ ok: true }));
      }
      lastError = `HTTP ${res.status}`;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Starter server did not become healthy at ${url} within ${timeoutMs}ms (${lastError})`);
}

async function serveStaticFile(reqPath, res) {
  const safePath = reqPath === "/" ? "/index.html" : reqPath;
  const candidate = path.resolve(WEB_DIST_DIR, `.${safePath}`);
  const withinDist = candidate.startsWith(WEB_DIST_DIR);
  let target = path.join(WEB_DIST_DIR, "index.html");

  if (withinDist) {
    try {
      const info = await stat(candidate);
      if (info.isFile()) {
        target = candidate;
      }
    } catch {
      // SPA fallback to index.html
    }
  }

  const ext = path.extname(target).toLowerCase();
  const content = await readFile(target);
  res.writeHead(200, { "content-type": MIME_TYPES[ext] || "application/octet-stream" });
  res.end(content);
}

async function proxyToBackend(req, res, backendBaseUrl) {
  const body = req.method === "GET" || req.method === "HEAD" ? undefined : await readRequestBody(req);
  const headers = {};
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    const lower = key.toLowerCase();
    if (lower === "host" || lower === "connection" || lower === "content-length") continue;
    headers[key] = Array.isArray(value) ? value.join(", ") : value;
  }
  const upstream = await fetch(`${backendBaseUrl}${req.url}`, {
    method: req.method,
    headers,
    body,
  });
  const outHeaders = {};
  upstream.headers.forEach((value, key) => {
    if (key.toLowerCase() === "transfer-encoding") return;
    outHeaders[key] = value;
  });
  const responseBytes = Buffer.from(await upstream.arrayBuffer());
  res.writeHead(upstream.status, outHeaders);
  res.end(responseBytes);
}

async function main() {
  for (const part of [SERVER, WEB]) {
    await run(part.dir, part.installCommand);
    await run(part.dir, part.buildCommand);
  }
  // Without DATABASE_URL the server keeps tasks in memory. PHP forgets that after each request, so Laravel gets SQLite.
  const storage = {};
  if (SERVER.runtime === "laravel" && !process.env.DATABASE_URL) {
    storage.DB_CONNECTION = "sqlite";
    storage.DB_DATABASE = path.join(await mkdtemp(path.join(tmpdir(), "starter-e2e-")), "tasks.sqlite");
    await writeFile(storage.DB_DATABASE, "");
  }
  if (process.env.DATABASE_URL || storage.DB_DATABASE) await run(SERVER.dir, DATABASE.migrationCommand, storage);

  const fake = new FakeCustd({
    origin: ORIGIN,
    audience: AUDIENCE,
    capabilities: ["sign_in"],
  });
  seedFakeCustd(fake);

  const authCodes = new Map();
  const backendBaseUrl = `http://${HARNESS_HOST}:${SERVER_PORT}`;
  let backendHealth = { ok: false };

  const server = http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url || "/", ORIGIN);
      const pathname = reqUrl.pathname;

      if (pathname === "/.well-known/custd.json" && req.method === "GET") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify(fake.discovery()));
        return;
      }

      if (pathname === "/__e2e/state" && req.method === "GET") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            server: SERVER.runtime,
            environmentId: fake.environmentId,
            backendHealth,
            reminders: fake.requests
              .filter((request) => request.method === "POST" && request.path.endsWith("/notify"))
              .map((request) => request.json),
            requestsCount: fake.requests.length,
          }),
        );
        return;
      }

      if (pathname === "/__auth/authorize" && req.method === "GET") {
        const cookies = parseCookies(req.headers.cookie);
        const personaKey = reqUrl.searchParams.get("persona") || cookies.custd_e2e_persona || "alpha-admin";
        const persona = PERSONAS[personaKey] || PERSONAS["alpha-admin"];
        const code = randomBytes(24).toString("base64url");
        authCodes.set(code, {
          persona,
          codeChallenge: reqUrl.searchParams.get("code_challenge") || "",
          redirectUri: reqUrl.searchParams.get("redirect_uri") || `${ORIGIN}/auth/callback`,
        });
        const redirect = new URL(reqUrl.searchParams.get("redirect_uri") || `${ORIGIN}/auth/callback`);
        redirect.searchParams.set("code", code);
        redirect.searchParams.set("state", reqUrl.searchParams.get("state") || "");
        redirect.searchParams.set("iss", ORIGIN);
        res.writeHead(302, { location: redirect.toString() });
        res.end();
        return;
      }

      if (pathname === "/__auth/token" && req.method === "POST") {
        const rawBody = (await readRequestBody(req)).toString("utf8");
        const form = new URLSearchParams(rawBody);
        const code = form.get("code") || "";
        const verifier = form.get("code_verifier") || "";
        const entry = authCodes.get(code);
        authCodes.delete(code);

        if (!entry || (entry.codeChallenge && sha256Base64Url(verifier) !== entry.codeChallenge)) {
          res.writeHead(400, { "content-type": "application/json" });
          res.end(JSON.stringify({ error: "invalid_grant" }));
          return;
        }

        const accessToken = fake.mintToken({
          subject: entry.persona.subject,
          organisationId: entry.persona.organisationId,
          role: entry.persona.role,
          roles: entry.persona.roles,
        });
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            access_token: accessToken,
            token_type: "Bearer",
            expires_in: 3600,
            scope: "openid profile email",
          }),
        );
        return;
      }

      if (
        pathname === "/.well-known/jwks.json" ||
        pathname.startsWith("/__custd/") ||
        pathname.startsWith("/api/v1/files/downloads/")
      ) {
        const rawBytes = req.method === "GET" || req.method === "HEAD" ? undefined : await readRequestBody(req);
        const headers = {};
        for (const [key, value] of Object.entries(req.headers)) {
          if (value !== undefined) headers[key] = Array.isArray(value) ? value.join(", ") : value;
        }
        const answer = fake.handle({
          method: req.method || "GET",
          url: reqUrl.toString(),
          headers,
          body: rawBytes ? rawBytes.toString("utf8") : null,
          bodyBytes: rawBytes ? new Uint8Array(rawBytes) : undefined,
        });
        res.writeHead(answer.status, answer.headers);
        res.end(answer.bodyBytes ? Buffer.from(answer.bodyBytes) : (answer.body ?? ""));
        return;
      }

      if (pathname === "/healthz" || pathname.startsWith("/api/")) {
        await proxyToBackend(req, res, backendBaseUrl);
        return;
      }

      await serveStaticFile(pathname, res);
    } catch (err) {
      res.writeHead(502, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: err instanceof Error ? err.message : "harness_error" }));
    }
  });

  await new Promise((resolve) => server.listen(new URL(ORIGIN).port, HARNESS_HOST, resolve));

  const child = start(SERVER.dir, SERVER.devCommand, {
    ...storage,
    HOST: HARNESS_HOST,
    PORT: String(SERVER_PORT),
    CUSTD_API_URL: `${ORIGIN}/__custd`,
    CUSTD_TOKEN_URL: `${ORIGIN}/__custd/oauth/token`,
    CUSTD_API_AUDIENCE: "custd-api",
    CUSTD_APP_CLIENT_ID: "starter-e2e-client",
    CUSTD_APP_CLIENT_SECRET: "starter-e2e-secret",
    CUSTD_ENVIRONMENT_ID: fake.environmentId,
    CUSTD_ISSUER: ORIGIN,
    CUSTD_JWKS_URL: `${ORIGIN}/__custd/.well-known/jwks.json`,
    CUSTD_APPLICATION_AUDIENCE: AUDIENCE,
  });

  const shutdown = () => {
    if (!child.killed) {
      child.kill("SIGTERM");
    }
    server.close(() => process.exit(0));
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  child.on("exit", (code) => {
    if (code !== null && code !== 0) {
      console.error(`[harness] the server exited early with code ${code}`);
      process.exit(code);
    }
  });

  backendHealth = await waitForHealthz(`${backendBaseUrl}/healthz`);
  console.log(`[harness] ready at ${ORIGIN}`);
}

main().catch((err) => {
  console.error("[harness] Fatal error:", err);
  process.exit(1);
});
