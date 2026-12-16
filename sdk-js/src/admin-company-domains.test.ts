import { describe, expect, it, vi } from "vitest";
import fixture from "../../contract-fixtures/company-domains.json";
import {
  COMPANY_DOMAIN_PUBLIC_SUFFIX_CODE,
  CompanyDomainProofMethod,
  CompanyDomainScope,
  CompanyDomainState,
  CustdClient,
} from "./index";

const base = "http://localhost:8080/api/v1";

function respond(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), { status });
}

function newDomains(...responses: Response[]) {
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
      };
    });
  return { domains: client.admin.domains, calls };
}

describe("company domains", () => {
  it("lists, adds, checks and removes the caller's domains", async () => {
    const { domains, calls } = newDomains(
      respond(200, fixture.list),
      respond(201, fixture.unproven),
      respond(200, fixture.unproven),
      respond(200, fixture.unproven),
      respond(204),
    );

    const list = await domains.list();
    const added = await domains.add({ name: "www.avantetravel.co.za", scope: CompanyDomainScope.Domain });
    await domains.get("d/1");
    const checked = await domains.check("d-1");
    await domains.remove("d-1");

    expect(list.domains[0]?.provenBy).toBe(CompanyDomainProofMethod.DNS);
    expect(list.domains[1]?.state).toBe(CompanyDomainState.Unproven);
    expect(added.record).toEqual({
      type: "TXT",
      name: "_custd-challenge.avantetravel.co.za",
      value: "custd-domain-verification=Zx81kQ",
    });
    expect(checked.lastCheckFailure).toContain("No TXT record");
    expect(calls()).toEqual([
      { route: `GET ${base}/domains`, body: undefined },
      { route: `POST ${base}/domains`, body: { name: "www.avantetravel.co.za", scope: "domain" } },
      { route: `GET ${base}/domains/d%2F1`, body: undefined },
      { route: `POST ${base}/domains/d-1/check`, body: undefined },
      { route: `DELETE ${base}/domains/d-1`, body: undefined },
    ]);
  });

  it("lets staff approve and withdraw another company's domain", async () => {
    const { domains, calls } = newDomains(
      respond(200, fixture.proven),
      respond(200, fixture.unproven),
      respond(200, fixture.list),
    );

    const approved = await domains.approve("d-1", { companySlug: "acme" });
    await domains.withdrawApproval("d-1", { companySlug: "acme" });
    const list = await domains.list({ companySlug: "acme" });

    expect(approved.state).toBe(CompanyDomainState.Proven);
    expect(approved.provenBy).toBe(CompanyDomainProofMethod.Operator);
    expect(list.domains).toHaveLength(2);
    expect(calls().map((call) => call.route)).toEqual([
      `POST ${base}/domains/d-1/approval?companySlug=acme`,
      `DELETE ${base}/domains/d-1/approval?companySlug=acme`,
      `GET ${base}/domains?companySlug=acme`,
    ]);
  });

  it("types a refusal", async () => {
    const { domains } = newDomains(respond(422, fixture.publicSuffixProblem));

    await expect(domains.add({ name: "co.za" })).rejects.toMatchObject({
      status: 422,
      code: COMPANY_DOMAIN_PUBLIC_SUFFIX_CODE,
    });
  });
});
