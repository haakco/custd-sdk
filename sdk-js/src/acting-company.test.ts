import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { withActingCompany } from "./acting-company.js";
import { CustdClient } from "./index.js";

type Operation = { parameters?: { name?: string; in?: string }[] };

const description = JSON.parse(
  readFileSync(new URL("../../contract-fixtures/api/openapi/admin-api.json", import.meta.url), "utf8"),
) as { paths: Record<string, Record<string, Operation>> };

describe("withActingCompany", () => {
  it("names the company on every described call outside /admin, and on no other", () => {
    const wrong = Object.entries(description.paths)
      .filter(([path]) => !path.startsWith("/api/v1/admin/") && !path.startsWith("/api/v1/producer-provisioning"))
      .flatMap(([path, methods]) => Object.values(methods).map((operation) => ({ path, operation })))
      .filter(({ path, operation }) => {
        const described = (operation.parameters ?? []).some((p) => p.name === "companySlug" && p.in === "query");
        return withActingCompany("acme", path.slice("/api/v1".length)).includes("companySlug=acme") !== described;
      });
    expect(wrong.map(({ path }) => path)).toEqual([]);
  });

  it("keeps the company a call names, and changes nothing without one", () => {
    expect(withActingCompany("acme", "/site-domains?companySlug=other")).toBe("/site-domains?companySlug=other");
    expect(withActingCompany("", "/site-domains")).toBe("/site-domains");
  });

  it("reaches the site domain calls of a client", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ domains: [] })));
    const client = new CustdClient({
      baseUrl: "https://custd.test",
      getToken: () => "token",
      fetch: fetchMock as unknown as typeof fetch,
      actingCompanySlug: "acme",
    });
    await client.admin.siteDomains.list();
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toBe(
      "https://custd.test/api/v1/site-domains?companySlug=acme",
    );
  });
});
