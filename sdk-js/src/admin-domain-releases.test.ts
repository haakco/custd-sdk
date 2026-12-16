import { describe, expect, it, vi } from "vitest";
import fixture from "../../contract-fixtures/domain-releases.json";
import { CustdClient, DOMAIN_IN_USE_CODE, DomainHoldingInUse, DomainHoldingState, DomainHoldingSurface } from "./index";

const base = "http://localhost:8080/api/v1/admin";

function respond(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), { status });
}

function newReleases(...responses: Response[]) {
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
  return { releases: client.admin.domainReleases, calls };
}

describe("domain releases", () => {
  it("lists the holders, then releases one company's holdings", async () => {
    const { releases, calls } = newReleases(respond(200, fixture.holders), respond(200, fixture.release));

    const holders = await releases.listDomainHolders("www.avantetravel.co.za");
    const released = await releases.releaseDomain({
      name: "www.avantetravel.co.za",
      companySlug: "avante",
      reason: "Owner proved it elsewhere",
    });

    expect(holders.holders[0]?.surface).toBe(DomainHoldingSurface.App);
    expect(holders.holders[0]?.inUse).toBeUndefined();
    expect(holders.holders[1]?.inUse).toBe(DomainHoldingInUse.MailRoutesHere);
    expect(released.holdings[0]?.state).toBe(DomainHoldingState.Released);
    expect(calls()).toEqual([
      { route: `GET ${base}/domain-holders?name=www.avantetravel.co.za`, body: undefined },
      {
        route: `POST ${base}/domain-releases`,
        body: { name: "www.avantetravel.co.za", companySlug: "avante", reason: "Owner proved it elsewhere" },
      },
    ]);
  });

  it("reads a name nobody holds as an empty list", async () => {
    const { releases } = newReleases(respond(200, fixture.emptyHolders));

    expect((await releases.listDomainHolders("nobody.example.com")).holders).toEqual([]);
  });

  it("types a refusal", async () => {
    const { releases } = newReleases(respond(409, fixture.inUseProblem));

    await expect(
      releases.releaseDomain({ name: "www.avantetravel.co.za", companySlug: "avante", reason: "r" }),
    ).rejects.toMatchObject({ status: 409, code: DOMAIN_IN_USE_CODE });
  });
});
