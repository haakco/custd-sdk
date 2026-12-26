import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { ApplicationPrincipal } from "./application-token-verifier.js";
import { AppUserGateway, type AppUserImportedRow, type AppUserImportField, CustdClient } from "./index.js";
import { FakeCustd } from "./testing.js";

type UpstreamCall = {
  method: string;
  path: string;
  query?: Record<string, string>;
  body?: unknown;
  status: number;
  response?: unknown;
};

type GatewayCase = {
  name: string;
  role: string;
  permissions?: string[];
  importPermissions?: string[];
  request: {
    method: string;
    path: string;
    query?: Record<string, string>;
    body?: unknown;
    bodyBytes?: number;
    token?: "none" | "forged" | "otherEnvironment";
  };
  upstream: UpstreamCall[];
  response: { status: number; body?: unknown };
  appRows?: AppUserImportedRow[];
  appFails?: boolean;
  appUndone?: boolean;
};

const fixture: {
  environmentId: string;
  organisationId: string;
  subject: string;
  importId: string;
  serverCredentialRoutes: string[];
  importFields: AppUserImportField[];
  cases: GatewayCase[];
} = JSON.parse(readFileSync(new URL("../../contract-fixtures/app-user-gateway.json", import.meta.url), "utf8"));

/** Null and absent are the same answer. */
function withoutNulls(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value ?? null, (_key, item) => (item === null ? undefined : item)) ?? "null");
}

function tokenFor(fake: FakeCustd, test: GatewayCase): string | undefined {
  if (test.request.token === "none") return undefined;
  const token = fake.mintToken({
    subject: fixture.subject,
    organisationId: fixture.organisationId,
    role: test.role,
    permissions: test.permissions,
    environmentId: test.request.token === "otherEnvironment" ? "01a104c3-fd1a-7f2e-9c54-5d3b4a1c9f10" : undefined,
  });
  return test.request.token === "forged" ? `${token.slice(0, -8)}AAAAAAAA` : token;
}

describe("AppUserGateway contract", () => {
  it.each(fixture.cases)("$name", async (test) => {
    const fake = new FakeCustd({ environmentId: fixture.environmentId });
    const upstream = [...test.upstream];
    const client = new CustdClient({
      baseUrl: "https://api.custd.test",
      getToken: () => "server-credential",
      environmentId: fixture.environmentId,
      issuer: fake.origin,
      applicationAudience: fake.audience,
      fetch: async (input, init) => {
        const request = new Request(input as RequestInfo, init);
        const url = new URL(request.url);
        if (!fixture.serverCredentialRoutes.some((prefix) => url.pathname.startsWith(prefix))) {
          return fake.fetch(input, init);
        }
        const expected = upstream.shift();
        const text = await request.text();
        expect({ method: request.method, path: url.pathname, query: Object.fromEntries(url.searchParams) }).toEqual({
          method: expected?.method,
          path: expected?.path,
          query: expected?.query ?? {},
        });
        if (expected?.body !== undefined) expect(JSON.parse(text)).toEqual(expected.body);
        expect(request.headers.get("authorization")).toBe("Bearer server-credential");
        const body = expected?.response === undefined ? null : JSON.stringify(expected.response);
        const type = (expected?.status ?? 0) >= 400 ? "application/problem+json" : "application/json";
        return new Response(body, { status: expected?.status, headers: { "content-type": type } });
      },
    });
    const rows: AppUserImportedRow[] = [];
    const undone: string[] = [];
    const gateway = new AppUserGateway(client.app, {
      imports: {
        fields: fixture.importFields,
        permissions: test.importPermissions,
        onCommitted: (principal: ApplicationPrincipal, importId, batch) => {
          expect([principal.organisationId, importId]).toEqual([fixture.organisationId, fixture.importId]);
          if (test.appFails) throw new Error("database password is hunter2");
          rows.push(...batch);
        },
        onUndone: (_principal, importId) => {
          undone.push(importId);
        },
      },
    });

    const { bodyBytes, body, query, method, path } = test.request;
    const answer = await gateway.handle({
      method,
      path,
      query,
      body: bodyBytes ? "x".repeat(bodyBytes) : body === undefined ? null : JSON.stringify(body),
      bearerToken: tokenFor(fake, test),
    });

    expect(answer.status).toBe(test.response.status);
    expect(withoutNulls(answer.body === "" ? null : JSON.parse(answer.body))).toEqual(withoutNulls(test.response.body));
    expect(upstream).toEqual([]);
    expect(rows).toEqual(test.appRows ?? []);
    expect(undone).toEqual(test.appUndone ? [fixture.importId] : []);
  });
});

describe("FakeCustd app-user tokens", () => {
  it.each(fixture.serverCredentialRoutes)("refuses them on %s like Custd does", async (prefix) => {
    const fake = new FakeCustd({ environmentId: fixture.environmentId });
    const answer = await fake.fetch(`${fake.apiBaseUrl}${prefix}environments/${fixture.environmentId}/plans`, {
      headers: { authorization: `Bearer ${fake.mintToken({ subject: fixture.subject })}` },
    });
    expect(answer.status).toBe(401);
  });
});
