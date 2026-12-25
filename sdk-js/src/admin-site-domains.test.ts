import { describe, expect, it, vi } from "vitest";
import recorded from "../../contract-fixtures/site-insights.json";
import { CustdClient, CustdRequestError, SITE_DOMAIN_NOT_VERIFIED_CODE, SiteRule } from "./index";

const base = "http://localhost:8080/api/v1";
const domainUuid = recorded.domain.domainUuid;
const siteUuid = recorded.domain.siteUuid;

function respond(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function newClient(...responses: Response[]): { client: CustdClient; fetchImpl: ReturnType<typeof vi.fn> } {
  const fetchImpl = vi.fn();
  for (const response of responses) fetchImpl.mockResolvedValueOnce(response);
  const client = new CustdClient({
    baseUrl: "http://localhost:8080",
    getToken: () => "admin-token",
    fetch: fetchImpl as unknown as typeof fetch,
  });
  return { client, fetchImpl };
}

function sent(fetchImpl: ReturnType<typeof vi.fn>, index: number): { url: string; method?: string; body?: unknown } {
  const [url, init] = fetchImpl.mock.calls[index] ?? [];
  const request = init as RequestInit;
  return {
    url: String(url),
    method: request.method,
    body: typeof request.body === "string" ? JSON.parse(request.body) : undefined,
  };
}

describe("site domain admin client", () => {
  it("replaces, reads and clears probes", async () => {
    const tcp = { kind: "tcp" as const, port: 443 };
    const observations = { resolvedIp: "192.0.2.1" };
    const result = { probes: [{ ...tcp, status: "down", detail: observations }] };
    const { client, fetchImpl } = newClient(respond(200, result), respond(200, result), respond(200, { probes: [] }));
    const domains = client.admin.siteDomains;
    const options = { companySlug: "acme" };
    const url = `${base}/site-domains/${domainUuid}/probes?companySlug=acme`;

    await domains.setProbes(domainUuid, [tcp], options);
    expect((await domains.listProbes(domainUuid, options)).probes[0]?.detail).toEqual(observations);
    expect(await domains.setProbes(domainUuid, [], options)).toEqual({ probes: [] });
    expect(sent(fetchImpl, 0)).toEqual({ url, method: "PUT", body: { probes: [tcp] } });
    expect(sent(fetchImpl, 1)).toEqual({ url, method: "GET", body: undefined });
    expect(sent(fetchImpl, 2)).toEqual({ url, method: "PUT", body: { probes: [] } });
  });

  it("replaces, reads and clears DNS expectations", async () => {
    const declared = {
      host: "example.com",
      recordType: "MX" as const,
      match: "exact" as const,
      values: ["10 mx.example.net"],
    };
    const result = { expectations: [{ ...declared, result: "pending", observed: null }] };
    const { client, fetchImpl } = newClient(
      respond(200, result),
      respond(200, result),
      respond(200, { expectations: null }),
    );
    const domains = client.admin.siteDomains;
    const options = { companySlug: "acme" };
    const url = `${base}/site-domains/${domainUuid}/dns-expectations?companySlug=acme`;

    await domains.setDNSExpectations(domainUuid, { expectations: [declared] }, options);
    expect((await domains.listDNSExpectations(domainUuid, options)).expectations).toEqual([
      { ...declared, result: "pending", observed: [] },
    ]);
    expect(await domains.setDNSExpectations(domainUuid, { expectations: [] }, options)).toEqual({ expectations: [] });
    expect(sent(fetchImpl, 0)).toEqual({ url, method: "PUT", body: { expectations: [declared] } });
    expect(sent(fetchImpl, 1)).toEqual({ url, method: "GET", body: undefined });
    expect(sent(fetchImpl, 2)).toEqual({ url, method: "PUT", body: { expectations: [] } });
  });

  it("sets, checks and clears mail senders", async () => {
    const sender = { address: "192.0.2.1", name: "mail1.example.com" };
    const unknown = { kind: "blocklist-psbl", result: "unknown", detail: "No answer", lastResult: "passed" };
    const subjects = [{ host: sender.name, address: sender.address, checks: [unknown] }];
    const result = { domainUuid, state: "completed", senders: [sender], snapshot: { checkedAt: "x", subjects } };
    const queued = { domainUuid, state: "queued", senders: [] };
    const { client, fetchImpl } = newClient(
      respond(200, result),
      respond(200, result),
      respond(200, queued),
      respond(202, queued),
    );
    const domains = client.admin.siteDomains;
    const options = { companySlug: "acme" };
    const check = `${base}/site-domains/${domainUuid}/mail-check?companySlug=acme`;
    const senders = `${base}/site-domains/${domainUuid}/mail-senders?companySlug=acme`;

    await domains.setMailSenders(domainUuid, { senders: [sender] }, options);
    expect((await domains.getMailCheck(domainUuid, options)).snapshot?.subjects).toEqual(subjects);
    expect(await domains.setMailSenders(domainUuid, { senders: [] }, options)).toEqual(queued);
    expect(await domains.requestMailCheck(domainUuid, options)).toEqual(queued);
    expect(sent(fetchImpl, 0)).toEqual({ url: senders, method: "PUT", body: { senders: [sender] } });
    expect(sent(fetchImpl, 1)).toEqual({ url: check, method: "GET", body: undefined });
    expect(sent(fetchImpl, 2)).toEqual({ url: senders, method: "PUT", body: { senders: [] } });
    expect(sent(fetchImpl, 3)).toEqual({ url: check, method: "POST", body: undefined });
  });

  it("adds and reads DMARC reports", async () => {
    const totals = { messages: 5, passed: 4, quarantined: 0, rejected: 1 };
    const result = { domainUuid, days: [{ date: "2026-12-07", reports: 1, ...totals }], sources: [] };
    const { client, fetchImpl } = newClient(respond(200, result), respond(200, result));
    const report = {
      reportKey: "google-1",
      policyDomain: "example.com",
      reporter: "google.com",
      periodStart: "2026-12-07T00:00:00Z",
      periodEnd: "2026-12-08T00:00:00Z",
      sources: [
        { address: "192.0.2.1", messages: 5, disposition: "none" as const, dkimAligned: false, spfAligned: true },
      ],
    };
    const url = `${base}/site-domains/${domainUuid}/dmarc-reports?companySlug=acme`;

    await client.admin.siteDomains.addDMARCReport(domainUuid, report, { companySlug: "acme" });
    expect(await client.admin.siteDomains.getDMARCReports(domainUuid, { companySlug: "acme" })).toEqual(result);
    expect(sent(fetchImpl, 0)).toEqual({ url, method: "POST", body: report });
    expect(sent(fetchImpl, 1)).toEqual({ url, method: "GET", body: undefined });
  });

  it("adds and reads mail complaint reports", async () => {
    const result = {
      domainUuid,
      lastReceivedAt: "2026-12-12T10:00:00Z",
      totalIncidents: 3,
      days: [{ date: "2026-12-12", reports: 1, incidents: 3 }],
      recent: [
        {
          reportKey: "yahoo-1",
          provider: "yahoo" as const,
          incidents: 3,
          reportedDomains: ["mail.example.com"],
          reportedAt: "2026-12-12T09:30:00Z",
          receivedAt: "2026-12-12T10:00:00Z",
        },
      ],
    };
    const { client, fetchImpl } = newClient(respond(200, result), respond(200, result));
    const report = {
      reportKey: "yahoo-1",
      provider: "yahoo" as const,
      incidents: 3,
      reportedDomains: ["mail.example.com"],
      reportedAt: "2026-12-12T09:30:00Z",
    };
    const url = `${base}/site-domains/${domainUuid}/mail-complaints?companySlug=acme`;

    await client.admin.siteDomains.addMailComplaint(domainUuid, report, { companySlug: "acme" });
    expect(await client.admin.siteDomains.getMailComplaints(domainUuid, { companySlug: "acme" })).toEqual(result);
    expect(sent(fetchImpl, 0)).toEqual({ url, method: "POST", body: report });
    expect(sent(fetchImpl, 1)).toEqual({ url, method: "GET", body: undefined });
  });

  it("adds and reads Google Postmaster readings", async () => {
    const result = {
      domainUuid,
      status: "ok" as const,
      stale: false,
      lastPolledAt: "2026-12-12T10:00:00Z",
      latestMetricDate: "2026-12-11",
      latestSpamRate: 0.002,
      days: [
        {
          date: "2026-12-11",
          status: "ok" as const,
          spamRate: 0.002,
          polledAt: "2026-12-12T10:00:00Z",
        },
      ],
    };
    const { client, fetchImpl } = newClient(respond(200, result), respond(200, result));
    const reading = {
      metricDate: "2026-12-11",
      status: "ok" as const,
      spamRate: 0.002,
      polledAt: "2026-12-12T10:00:00Z",
    };
    const url = `${base}/site-domains/${domainUuid}/mail-postmaster?companySlug=acme`;

    await client.admin.siteDomains.addMailPostmasterReading(domainUuid, reading, { companySlug: "acme" });
    expect(await client.admin.siteDomains.getMailPostmaster(domainUuid, { companySlug: "acme" })).toEqual(result);
    expect(sent(fetchImpl, 0)).toEqual({ url, method: "POST", body: reading });
    expect(sent(fetchImpl, 1)).toEqual({ url, method: "GET", body: undefined });
  });

  it("syncs external findings for a reporter", async () => {
    const finding = {
      rule: "awthy.weak-2fa",
      url: "https://www.example.com/wp-login.php",
      severity: "high" as const,
      title: "Admin accounts without 2FA",
      evidence: "2 administrator accounts lack 2FA",
      fix: "Require 2FA for administrators",
      source: "awthy",
    };
    const response = {
      reporter: "awthy",
      activeCount: 1,
      openedCount: 1,
      fixedCount: 0,
      syncedAt: "2026-12-11T20:00:00Z",
    };
    const cleared = {
      reporter: "awthy",
      activeCount: 0,
      openedCount: 0,
      fixedCount: 1,
      syncedAt: "2026-12-11T20:05:00Z",
    };
    const { client, fetchImpl } = newClient(respond(200, response), respond(200, cleared));
    const url = `${base}/site-domains/${domainUuid}/external-findings`;

    expect(
      await client.admin.siteDomains.syncExternalFindings(domainUuid, { reporter: "awthy", findings: [finding] }),
    ).toEqual(response);
    expect(
      await client.admin.siteDomains.syncExternalFindings(
        domainUuid,
        { reporter: "awthy", findings: [] },
        { companySlug: "acme" },
      ),
    ).toEqual(cleared);
    expect(sent(fetchImpl, 0)).toEqual({ url, method: "PUT", body: { reporter: "awthy", findings: [finding] } });
    expect(sent(fetchImpl, 1)).toEqual({
      url: `${url}?companySlug=acme`,
      method: "PUT",
      body: { reporter: "awthy", findings: [] },
    });
  });

  it("lists every Site's domains in one request when no Site is named", async () => {
    const other = { ...recorded.domain, siteUuid: "0198a3b2-0000-7000-8000-0000000000ff" };
    const { client, fetchImpl } = newClient(respond(200, { domains: [recorded.domain, other] }));

    const listed = await client.admin.siteDomains.list();

    expect(sent(fetchImpl, 0)).toEqual({ url: `${base}/site-domains`, method: "GET", body: undefined });
    expect(listed.domains.map((domain) => domain.siteUuid)).toEqual([siteUuid, other.siteUuid]);
  });

  it("names the company domain whose record verifies a domain", async () => {
    const { client } = newClient(respond(200, recorded.companyDomainVerifiedDomain), respond(200, recorded.domain));
    const covered = await client.admin.siteDomains.get(recorded.companyDomainVerifiedDomain.domainUuid);
    expect(covered.ownership.companyDomain).toBe("example.com");
    expect(covered.ownership.companyDomainUuid).toBe("0198a3b2-0000-7000-8000-000000000a01");
    expect(covered.ownership.instructions.dnsRecordDomain).toBe("example.com");
    const attested = await client.admin.siteDomains.get(domainUuid);
    expect(attested.ownership.instructions.dnsRecordName).toBeUndefined();
  });

  it("sends and returns what a domain is watched for", async () => {
    const { client, fetchImpl } = newClient(respond(201, { ...recorded.domain, watch: "records" }));
    const domain = await client.admin.siteDomains.create({ host: "mail.example.com", watch: "records" });
    expect(domain.watch).toBe("records");
    expect(sent(fetchImpl, 0).body).toEqual({ host: "mail.example.com", watch: "records" });
  });

  it("sends every operation to its admin-api route and returns the recorded response", async () => {
    const sites = (...responses: Response[]) => {
      const pair = newClient(...responses);
      return { domains: pair.client.admin.siteDomains, fetchImpl: pair.fetchImpl };
    };
    const { domains, fetchImpl } = sites(
      respond(201, recorded.pendingDomain),
      respond(200, recorded.domainList),
      respond(200, recorded.domain),
      respond(200, recorded.domain),
      respond(200, recorded.domain),
      respond(200, recorded.domain),
      respond(200, recorded.pendingDomain),
      respond(202, recorded.domain),
      respond(200, recorded.findingList),
      respond(200, recorded.domain),
      respond(200, recorded.incidentList),
      respond(200, recorded.alertDestination),
      respond(200, recorded.alertDestination),
      respond(200, recorded.searchAccount),
      respond(200, recorded.searchPerformance),
      respond(200, recorded.searchConnection),
      respond(204),
      respond(204),
    );
    const item = `${base}/site-domains/${domainUuid}`;
    const acme = { companySlug: "acme" };

    expect(await domains.create({ siteUuid, host: "www.example.com" })).toEqual(recorded.pendingDomain);
    expect((await domains.list(siteUuid, acme)).domains).toHaveLength(2);
    const domain = await domains.get(domainUuid);
    expect(domain.ownership.attestation?.clientId).toBe("awthy-site-broker");
    const { cachedResponseMs, uncachedResponseMs, pages } = domain.checks.warming;
    expect([cachedResponseMs, uncachedResponseMs]).toEqual([0, undefined]);
    expect(pages?.map((page) => [page.stopped, page.cacheStatus, page.lastFailure])).toEqual([
      [false, "hit", undefined],
      [true, undefined, "HTTP 403"],
    ]);
    expect((await domains.verify(domainUuid)).ownership.verified).toBe(true);
    expect((await domains.attest(domainUuid)).ownership.verifiedBy).toBe("attested");
    expect((await domains.updateSettings(domainUuid, { watch: "uptime", addressKind: "temporary" })).domainUuid).toBe(
      domainUuid,
    );
    expect((await domains.unattest(domainUuid)).ownership.lastCheckFailure).toBe("no TXT record found");
    expect((await domains.requestAudit(domainUuid)).audit.lastSummary?.high).toBe(1);
    const findings = await domains.listFindings(domainUuid, "all");
    expect(findings.findings.map((finding) => finding.rule)).toEqual([SiteRule.TitleMissing, SiteRule.UptimeDown]);
    expect((await domains.setCheckMode(domainUuid, "warm")).checks.openIncident?.failedChecks).toBe(3);
    expect((await domains.listIncidents(domainUuid)).incidents[1]?.resolvedAt).toBe("2026-11-12T01:20:00Z");
    expect((await domains.getAlertDestination(siteUuid)).recipients[0]?.email).toBe("owner@example.com");
    expect(
      (await domains.setAlertDestination({ memberUuids: ["0198a3b2-0000-7000-8000-000000000200"] })).siteUuid,
    ).toBe(siteUuid);
    expect((await domains.getSearchAccount()).googleConfigured).toBe(true);
    const performance = await domains.getSearchPerformance(domainUuid, 28);
    expect(performance.sources[0]?.daily[0]?.clicks).toBe(4);
    expect(performance.strikingDistance[0]?.key).toBe("cheap widgets");
    const connection = await domains.connectSearch(domainUuid, "google", { property: "sc-domain:example.com" });
    expect(connection.status).toBe("active");
    await expect(domains.disconnectSearch(domainUuid, "bing")).resolves.toBeUndefined();
    await expect(domains.delete(domainUuid, acme)).resolves.toBeUndefined();

    const calls = fetchImpl.mock.calls.map((_, index) => sent(fetchImpl, index));
    expect(calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      `POST ${base}/site-domains`,
      `GET ${base}/site-domains?siteUuid=${siteUuid}&companySlug=acme`,
      `GET ${item}`,
      `POST ${item}/verify`,
      `POST ${item}/attestation`,
      `PUT ${item}/settings`,
      `DELETE ${item}/attestation`,
      `POST ${item}/audit`,
      `GET ${item}/findings?state=all`,
      `PUT ${item}/checks`,
      `GET ${item}/incidents`,
      `GET ${base}/site-domains/alert-destination?siteUuid=${siteUuid}`,
      `PUT ${base}/site-domains/alert-destination`,
      `GET ${base}/site-domains/search-account`,
      `GET ${item}/search?days=28`,
      `PUT ${item}/search/google`,
      `DELETE ${item}/search/bing`,
      `DELETE ${item}?companySlug=acme`,
    ]);
    expect(calls[0]?.body).toEqual({ siteUuid, host: "www.example.com" });
    expect(calls[9]?.body).toEqual({ mode: "warm" });
    expect(calls[12]?.body).toEqual({ memberUuids: ["0198a3b2-0000-7000-8000-000000000200"] });
    expect(calls[15]?.body).toEqual({ property: "sc-domain:example.com" });
  });

  it("surfaces the not-verified problem code when an audit is refused", async () => {
    const problem = {
      type: "about:blank",
      title: "Conflict",
      status: 409,
      detail: "site domain: verify the domain before asking for an audit",
      code: SITE_DOMAIN_NOT_VERIFIED_CODE,
    };
    const { client } = newClient(respond(409, problem));

    const refusal = client.admin.siteDomains.requestAudit(domainUuid);

    await expect(refusal).rejects.toBeInstanceOf(CustdRequestError);
    await expect(refusal).rejects.toMatchObject({ status: 409, code: SITE_DOMAIN_NOT_VERIFIED_CODE });
  });

  it("reads registration history and manages domain moves", async () => {
    const move = {
      uuid: "m-1",
      domainUuid,
      direction: "move_in",
      state: "active",
      expectedRecords: [],
      steps: [],
      warnings: [],
      consecutiveMatches: 0,
      requiredMatches: 3,
      startedAt: "2026-12-21T08:00:00Z",
      expiresAt: "2026-12-24T08:00:00Z",
    };
    const { client, fetchImpl } = newClient(
      respond(200, { periods: [] }),
      respond(200, { moves: [move] }),
      respond(201, move),
      respond(200, move),
      respond(200, move),
      respond(200, { ...move, state: "cancelled" }),
    );
    const domains = client.admin.siteDomains;
    const item = `${base}/site-domains/${domainUuid}`;
    expect((await domains.getRegistrationHistory(domainUuid)).periods).toEqual([]);
    expect((await domains.listDomainMoves(domainUuid)).moves).toHaveLength(1);
    expect((await domains.startDomainMove(domainUuid, { direction: "move_in", expectedRecords: [] })).uuid).toBe("m-1");
    expect((await domains.getDomainMove(domainUuid, "m-1")).state).toBe("active");
    expect((await domains.extendDomainMove(domainUuid, "m-1", { addHours: 24 })).uuid).toBe("m-1");
    expect((await domains.cancelDomainMove(domainUuid, "m-1")).state).toBe("cancelled");
    expect(fetchImpl.mock.calls.map((_c, i) => sent(fetchImpl, i))).toMatchObject([
      { url: `${item}/registration-history`, method: "GET" },
      { url: `${item}/moves`, method: "GET" },
      { url: `${item}/moves`, method: "POST" },
      { url: `${item}/moves/m-1`, method: "GET" },
      { url: `${item}/moves/m-1/extend`, method: "POST", body: { addHours: 24 } },
      { url: `${item}/moves/m-1/cancel`, method: "POST" },
    ]);
  });
});
