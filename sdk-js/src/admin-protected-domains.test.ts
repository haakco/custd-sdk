import { describe, expect, it, vi } from "vitest";
import fixture from "../../contract-fixtures/protected-domains.json";
import {
  CustdClient,
  PROTECTED_DOMAIN_RANKING_CODE,
  ProtectedDomainSource,
  ProtectedDomainSurface,
  type ResponseMetadata,
} from "./index";

const base = "http://localhost:8080/api/v1";

function respond(status: number, body?: unknown, headers: Record<string, string> = {}): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), { status, headers });
}

function newAdmin(...responses: Response[]) {
  const fetchImpl = vi.fn();
  for (const response of responses) fetchImpl.mockResolvedValueOnce(response);
  const client = new CustdClient({
    baseUrl: "http://localhost:8080",
    getToken: () => "token",
    fetch: fetchImpl as unknown as typeof fetch,
  });
  const calls = () =>
    fetchImpl.mock.calls.map(([url, init]) => {
      const request = init as RequestInit;
      return {
        route: `${request.method} ${String(url)}`,
        body: typeof request.body === "string" ? JSON.parse(request.body) : undefined,
        ifNoneMatch: new Headers(request.headers).get("If-None-Match"),
      };
    });
  return { admin: client.admin, calls };
}

describe("protected domain sync", () => {
  it("exports with an ETag and reports an unchanged list", async () => {
    const { admin, calls } = newAdmin(
      respond(200, fixture.export, { ETag: fixture.etag }),
      respond(304, undefined, { "X-Request-Id": "req-2" }),
      respond(403, { title: "Forbidden", status: 403, code: "forbidden" }),
    );

    const first = await admin.protectedDomainSync.export();
    const metadata: ResponseMetadata = { requestId: "" };
    const second = await admin.protectedDomainSync.export(fixture.etag, { metadata });

    expect(first).toEqual({ status: "modified", data: fixture.export, etag: fixture.etag });
    expect(second).toEqual({ status: "not_modified", etag: fixture.etag });
    expect(metadata.requestId).toBe("req-2");
    await expect(admin.protectedDomainSync.export(fixture.etag)).rejects.toMatchObject({ code: "forbidden" });
    expect(calls().map((call) => call.route)).toEqual(Array(3).fill(`GET ${base}/protected-domains/export`));
    expect(calls().map((call) => call.ifNoneMatch)).toEqual([null, fixture.etag, fixture.etag]);
  });

  it("adds and removes with the staff reference, and types the ranking refusal", async () => {
    const { admin, calls } = newAdmin(respond(201, fixture.domain), respond(204), respond(409, fixture.rankingProblem));
    const removal = { reason: "Mistake", staffReference: "staff-1" };

    const added = await admin.protectedDomainSync.add({
      name: "absa.co.za",
      reason: "Bank",
      staffReference: "staff-1",
    });
    await admin.protectedDomainSync.remove("absa.co.za", removal);

    expect(added.source).toBe(ProtectedDomainSource.Operator);
    await expect(admin.protectedDomainSync.remove("google.com", removal)).rejects.toMatchObject({
      status: 409,
      code: PROTECTED_DOMAIN_RANKING_CODE,
    });
    expect(calls()).toMatchObject([
      {
        route: `POST ${base}/protected-domains`,
        body: { name: "absa.co.za", reason: "Bank", staffReference: "staff-1" },
      },
      { route: `DELETE ${base}/protected-domains/absa.co.za`, body: removal },
      { route: `DELETE ${base}/protected-domains/google.com`, body: removal },
    ]);
  });
});

describe("protected domain operator", () => {
  it("manages names and exceptions", async () => {
    const { admin, calls } = newAdmin(
      respond(200, fixture.list),
      respond(201, fixture.domain),
      respond(204),
      respond(200, fixture.held),
      respond(200, fixture.exceptionList),
      respond(201, fixture.exception),
      respond(204),
    );
    const operator = admin.protectedDomains;

    const page = await operator.list({ search: "absa", source: ProtectedDomainSource.Ranking, limit: 50, offset: 100 });
    await operator.add({ name: "absa.co.za", reason: "Bank" });
    await operator.remove("d/1", "Mistake");
    const held = await operator.listHeldNames();
    const exceptions = await operator.listExceptions({ search: "acme" });
    await operator.allowException({ companySlug: "acme", name: "absa.co.za", reason: "Our client" });
    await operator.withdrawException("e-1", "Left");

    expect(page.total).toBe(9001);
    expect(held.heldNames[0]?.surface).toBe(ProtectedDomainSurface.SignIn);
    expect(exceptions.exceptions[0]?.companyName).toBe("Acme Inc");
    expect(calls()).toMatchObject([
      { route: `GET ${base}/admin/protected-domains?search=absa&source=ranking&limit=50&offset=100` },
      { route: `POST ${base}/admin/protected-domains`, body: { name: "absa.co.za", reason: "Bank" } },
      { route: `DELETE ${base}/admin/protected-domains/d%2F1`, body: { reason: "Mistake" } },
      { route: `GET ${base}/admin/protected-domains/held` },
      { route: `GET ${base}/admin/protected-domain-exceptions?search=acme` },
      {
        route: `POST ${base}/admin/protected-domain-exceptions`,
        body: { companySlug: "acme", name: "absa.co.za", reason: "Our client" },
      },
      { route: `DELETE ${base}/admin/protected-domain-exceptions/e-1`, body: { reason: "Left" } },
    ]);
  });
});
