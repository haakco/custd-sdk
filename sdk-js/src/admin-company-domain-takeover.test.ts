import { describe, expect, it, vi } from "vitest";
import fixture from "../../contract-fixtures/domain-takeover.json";
import {
  CustdClient,
  DOMAIN_PROOF_MISSING_CODE,
  DOMAIN_TAKEOVER_REFUSED_CODE,
  DomainHoldingState,
  DomainHoldingSurface,
  TakeoverRefusal,
} from "./index";

const base = "http://localhost:8080/api/v1";

function respond(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status });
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
      return { route: `${request.method} ${String(url)}`, body: request.body };
    });
  return { domains: client.admin.domains, calls };
}

describe("company domain takeover", () => {
  it("previews the takeover, then takes over", async () => {
    const { domains, calls } = newDomains(respond(200, fixture.preview), respond(200, fixture.takeOver));

    const preview = await domains.previewTakeover("d/1", { companySlug: "acme" });
    const taken = await domains.takeOver("d-1");

    const [takeable, refused] = preview.holdings;
    expect(preview.domain).toBe("avantetravel.co.za");
    expect(takeable?.refusal).toBeUndefined();
    expect(takeable?.surface).toBe(DomainHoldingSurface.App);
    expect(refused?.refusal).toBe(TakeoverRefusal.RecordPublished);
    expect(refused?.refusalDetail).toContain("still published");
    expect(taken.holdings[0]?.state).toBe(DomainHoldingState.Released);
    expect(taken.holdings[1]?.state).toBe(DomainHoldingState.Releasing);
    expect(calls()).toEqual([
      { route: `GET ${base}/domains/d%2F1/take-over?companySlug=acme`, body: undefined },
      { route: `POST ${base}/domains/d-1/take-over`, body: undefined },
    ]);
  });

  it("reads no holdings as an empty list", async () => {
    const { domains } = newDomains(respond(200, fixture.emptyPreview));

    expect((await domains.previewTakeover("d-1")).holdings).toEqual([]);
  });

  it("types a refusal", async () => {
    const { domains } = newDomains(respond(409, fixture.refusedProblem), respond(409, fixture.proofMissingProblem));

    await expect(domains.takeOver("d-1")).rejects.toMatchObject({ status: 409, code: DOMAIN_TAKEOVER_REFUSED_CODE });
    await expect(domains.takeOver("d-1")).rejects.toMatchObject({ status: 409, code: DOMAIN_PROOF_MISSING_CODE });
  });
});
