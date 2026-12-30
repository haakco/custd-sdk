// A FakeCustd listening on a real port, so a server under test calls it exactly as it calls Custd.
import http from "node:http";
import { FakeCustd } from "../../../sdk-js/dist/testing.js";

export async function startCustd() {
  const controls = { delayMs: 0, failNotify: false };
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    const url = new URL(req.url, origin);
    if (controls.delayMs && url.pathname.endsWith("/notify")) {
      await new Promise((resolve) => setTimeout(resolve, controls.delayMs));
    }
    if (controls.failNotify && url.pathname.endsWith("/notify")) {
      res.writeHead(400, { "content-type": "application/json" });
      res.end('{"error":"refused_by_test"}');
      return;
    }
    const answer = fake.handle({
      method: req.method,
      url: url.toString(),
      headers: req.headers,
      body: body.length ? body.toString("utf8") : null,
      bodyBytes: body.length ? new Uint8Array(body) : undefined,
    });
    // The fake puts the filename in this header as it is, and Node refuses to send letters outside Latin-1.
    const { "content-disposition": _, ...headers } = answer.headers;
    res.writeHead(answer.status, headers);
    res.end(answer.bodyBytes ? Buffer.from(answer.bodyBytes) : (answer.body ?? ""));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const fake = new FakeCustd({ origin, audience: "starter-app-api", capabilities: ["sign_in"] });

  return {
    origin,
    controls,
    token: (subject, organisationId, role, audience) =>
      fake.mintToken({ subject, organisationId, role, roles: [role], audience }),
    sentReminders: () =>
      fake.requests.filter((r) => r.method === "POST" && r.path.endsWith("/notify")).map((r) => r.json),
    env: {
      CUSTD_API_URL: `${origin}/__custd`,
      CUSTD_TOKEN_URL: `${origin}/__custd/oauth/token`,
      CUSTD_API_AUDIENCE: "custd-api",
      CUSTD_APP_CLIENT_ID: "starter-contract-client",
      CUSTD_APP_CLIENT_SECRET: "starter-contract-secret",
      CUSTD_ENVIRONMENT_ID: fake.environmentId,
      CUSTD_ISSUER: origin,
      CUSTD_JWKS_URL: `${origin}/__custd/.well-known/jwks.json`,
      CUSTD_APPLICATION_AUDIENCE: "starter-app-api",
      CUSTD_APPLICATION_NATIVE_AUDIENCE: "starter-native-api",
    },
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}
