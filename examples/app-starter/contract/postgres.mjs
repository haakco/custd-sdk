// PostgreSQL as Custd hosting presents it: TLS only, with a certificate the app must verify against a CA file.
// A small proxy adds the TLS, so any PostgreSQL works, and can lose a reply after the database has committed.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { TLSSocket } from "node:tls";
import pg from "pg";

const READY_IDLE = Buffer.from([0x5a, 0, 0, 0, 5, 0x49]);
const SSL_REQUEST = Buffer.from([0, 0, 0, 8, 4, 210, 22, 47]);

/** Creates a CA, a certificate for localhost, a certificate for another host, and an unrelated CA. */
function createCertificates() {
  const dir = mkdtempSync(path.join(tmpdir(), "starter-tls-"));
  const file = (name) => path.join(dir, name);
  const openssl = (...args) => execFileSync("openssl", args, { cwd: dir, stdio: "pipe" });
  for (const ca of ["ca", "other-ca"]) {
    openssl("req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj", `/CN=${ca}`,
      "-addext", "basicConstraints=critical,CA:TRUE", "-keyout", `${ca}.key`, "-out", `${ca}.crt`);
  }
  for (const [name, host] of [["server", "localhost"], ["wrong-host", "elsewhere.example"]]) {
    openssl("req", "-newkey", "rsa:2048", "-nodes", "-subj", `/CN=${host}`, "-keyout", `${name}.key`, "-out", `${name}.csr`);
    writeFileSync(file(`${name}.ext`), `subjectAltName=DNS:${host}\n`);
    openssl("x509", "-req", "-days", "2", "-in", `${name}.csr`, "-CA", "ca.crt", "-CAkey", "ca.key",
      "-CAcreateserial", "-extfile", `${name}.ext`, "-out", `${name}.crt`);
  }
  const pair = (name) => ({ key: readFileSync(file(`${name}.key`)), cert: readFileSync(file(`${name}.crt`)) });
  return {
    caFile: file("ca.crt"),
    otherCaFile: file("other-ca.crt"),
    server: pair("server"),
    wrongHost: pair("wrong-host"),
    remove: () => rmSync(dir, { recursive: true, force: true }),
  };
}

export async function startPostgres(adminUrl, name) {
  const certificates = createCertificates();
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${name}`);
  const upstream = new URL(adminUrl);
  upstream.pathname = `/${name}`;
  const db = new pg.Pool({ connectionString: upstream.toString(), application_name: "suite" });

  const proxies = [];
  let losingReply = false;
  const connect = (client, identity) => {
    client.on("error", () => client.destroy());
    client.once("data", (first) => {
      if (!first.equals(SSL_REQUEST)) return client.destroy(); // Hosting refuses plaintext too.
      client.write("S");
      const secure = new TLSSocket(client, { isServer: true, ...identity });
      const database = net.connect(Number(upstream.port || 5432), upstream.hostname);
      const close = () => {
        secure.destroy();
        client.destroy();
        database.destroy();
      };
      for (const socket of [secure, database]) socket.on("error", close).on("close", close);
      secure.on("data", (chunk) => database.write(chunk));
      let seen = Buffer.alloc(0);
      database.on("data", (chunk) => {
        if (losingReply) {
          // "UPDATE 1", then "ready, not in a transaction": the change is committed. Hang up before saying so.
          seen = Buffer.concat([seen, chunk]);
          const updated = seen.indexOf("UPDATE 1\0");
          if (updated >= 0 && seen.includes(READY_IDLE, updated)) {
            losingReply = false;
            return close();
          }
        }
        secure.write(chunk);
      });
    });
  };
  const listen = async (identity) => {
    const proxy = net.createServer((client) => connect(client, identity));
    await new Promise((resolve) => proxy.listen(0, "127.0.0.1", resolve));
    proxies.push(proxy);
    return proxy.address().port;
  };
  const hostingUrl = (port, caFile) =>
    `postgresql://${upstream.username}:${upstream.password}@localhost:${port}/${name}` +
    `?sslmode=verify-full&sslrootcert=${encodeURIComponent(caFile)}`;
  const port = await listen(certificates.server);

  return {
    db,
    url: hostingUrl(port, certificates.caFile),
    untrustedUrl: hostingUrl(port, certificates.otherCaFile),
    wrongHostUrl: hostingUrl(await listen(certificates.wrongHost), certificates.caFile),
    loseNextUpdateReply: () => {
      losingReply = true;
    },
    dropConnections: () =>
      admin.query(
        "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND application_name <> 'suite'",
        [name],
      ),
    close: async () => {
      for (const proxy of proxies) proxy.close();
      await db.end();
      // Its connections close a moment later, and dropping the database under them would be an error in the suite.
      const open = "SELECT 1 FROM pg_stat_activity WHERE datname = $1 AND application_name = 'suite'";
      while ((await admin.query(open, [name])).rowCount) await new Promise((resolve) => setTimeout(resolve, 50));
      await admin.query(`DROP DATABASE ${name} WITH (FORCE)`);
      await admin.end();
      certificates.remove();
    },
  };
}
