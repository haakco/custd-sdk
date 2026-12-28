// Runs one starter server the way custd.yaml declares it.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import http from "node:http";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(here);

export function loadManifest(language) {
  return parse(readFileSync(path.join(root, "servers", language, "custd.yaml"), "utf8"));
}

/** Runs a declared command to its end, in the server's directory, without a shell. */
export function run(manifest, command, env = {}) {
  return new Promise((resolve, reject) => {
    const child = start(manifest, command, env);
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, output: child.output, stdout: child.text }));
  });
}

function start(manifest, [program, ...args], env) {
  const child = spawn(program, args, {
    cwd: path.join(root, manifest.server.dir),
    env: { ...process.env, PATH: `${here}/commands:${process.env.PATH}`, ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.output = "";
  child.text = "";
  child.stdout.on("data", (chunk) => {
    child.output += chunk;
    child.text += chunk;
  });
  child.stderr.on("data", (chunk) => (child.output += chunk));
  return child;
}

async function freePort() {
  const probe = net.createServer();
  await new Promise((resolve) => probe.listen(0, "127.0.0.1", resolve));
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

export async function serve(manifest, env) {
  const port = await freePort();
  const child = start(manifest, manifest.server.runCommand, { ...env, PORT: String(port) });
  const exited = new Promise((resolve) => child.on("close", (code, signal) => resolve(code ?? signal)));

  const app = {
    port,
    exited,
    log: () => child.output,
    running: () => child.exitCode === null && child.signalCode === null,
    stop: () => child.kill("SIGTERM"),
    kill: () => child.kill("SIGKILL"),
    /** Sends one request on its own connection. `body` may be a string, bytes, an object (JSON) or an iterable (chunked). */
    request(method, url, { token, body, headers = {}, timeoutMs = 15_000 } = {}) {
      return new Promise((resolve, reject) => {
        const json = body !== undefined && body !== null && Object.getPrototypeOf(body) === Object.prototype;
        const payload = json ? JSON.stringify(body) : body;
        const chunked = payload !== undefined && typeof payload !== "string" && !Buffer.isBuffer(payload);
        const all = { ...headers };
        if (token) all.authorization ??= `Bearer ${token}`;
        if (json) all["content-type"] ??= "application/json";
        if (payload !== undefined && !chunked) all["content-length"] = Buffer.byteLength(payload);
        const req = http.request({ host: "127.0.0.1", port, method, path: url, headers: all, agent: false }, (res) => {
          const chunks = [];
          res.on("data", (chunk) => chunks.push(chunk));
          res.on("error", reject);
          res.on("end", () => {
            const text = Buffer.concat(chunks).toString("utf8");
            let parsed;
            try {
              parsed = JSON.parse(text);
            } catch {
              parsed = undefined;
            }
            resolve({ status: res.statusCode, text, json: parsed });
          });
        });
        const timer = setTimeout(
          () => req.destroy(new Error(`${method} ${url} gave no answer in ${timeoutMs} ms`)),
          timeoutMs,
        );
        req.on("error", reject);
        req.on("close", () => {
          clearTimeout(timer);
          reject(new Error(`${method} ${url} was closed without an answer`));
        });
        if (chunked) for (const chunk of payload) req.write(chunk);
        req.end(chunked ? undefined : payload);
      });
    },
    /** Sends headers that promise a body, and never sends it. Resolves with the reply's status, or null. */
    promiseBody(method, url, { token, length = 5_000_000, waitMs = 3000 } = {}) {
      const socket = net.connect(port, "127.0.0.1");
      const auth = token ? `Authorization: Bearer ${token}\r\n` : "";
      socket.write(
        `${method} ${url} HTTP/1.1\r\nHost: starter\r\n${auth}Content-Type: application/pdf\r\nContent-Length: ${length}\r\n\r\n`,
      );
      const status = new Promise((resolve) => {
        const timer = setTimeout(() => resolve(null), waitMs);
        socket.on("error", () => resolve(null));
        socket.once("data", (chunk) => {
          clearTimeout(timer);
          resolve(Number(chunk.toString("latin1").split(" ")[1]));
        });
      });
      return { status, close: () => socket.destroy() };
    },
  };

  const deadline = Date.now() + 30_000;
  for (;;) {
    if (!app.running()) throw new Error(`the server stopped at startup:\n${app.log()}`);
    const health = await app.request("GET", "/healthz", { timeoutMs: 2000 }).catch(() => null);
    if (health?.status === 200) return app;
    if (Date.now() > deadline) {
      app.kill();
      throw new Error(`the server did not become healthy:\n${app.log()}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}
