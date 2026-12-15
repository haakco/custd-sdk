import { describe, expect, it, vi } from "vitest";
import { type CampaignJourney, type CampaignJourneyDraft, CustdClient } from "./index";

describe("campaign email signup form", () => {
  it("gets and updates a company form through the API transport", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ enabled: false }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ enabled: true, url: "https://custd.test/campaign-signup/agency" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );
    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "campaign-token",
      fetch: fetchImpl as unknown as typeof fetch,
    });

    const form = await client.admin.campaignEmail.getSignupForm("agency store/001");
    const updated = await client.admin.campaignEmail.setSignupForm("agency store/001", true);

    expect(form).toEqual({ enabled: false });
    expect(updated).toEqual({ enabled: true, url: "https://custd.test/campaign-signup/agency" });
    expect(fetchImpl).toHaveBeenNthCalledWith(
      1,
      "http://localhost:8080/api/v1/campaign-email/signup-forms/agency%20store%2F001",
      expect.objectContaining({
        method: "GET",
        headers: expect.objectContaining({ Authorization: "Bearer campaign-token" }),
      }),
    );
    expect(fetchImpl).toHaveBeenNthCalledWith(
      2,
      "http://localhost:8080/api/v1/campaign-email/signup-forms/agency%20store%2F001",
      expect.objectContaining({ method: "PUT", body: JSON.stringify({ enabled: true }) }),
    );
  });
});

describe("campaign email audience lists", () => {
  it("lists and creates typed tenant audience lists", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            lists: [
              {
                createdAt: "2026-12-02T10:00:00Z",
                name: "Product News",
                signupUrl: "https://custd.test/signup/list-1",
                uuid: "list-1",
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            createdAt: "2026-12-02T10:00:00Z",
            name: "Product News",
            uuid: "list-1",
          }),
          { status: 201, headers: { "content-type": "application/json" } },
        ),
      );
    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "campaign-token",
      fetch: fetchImpl as unknown as typeof fetch,
    });

    const lists = await client.admin.campaignEmail.listAudienceLists("agency store/001");
    const created = await client.admin.campaignEmail.createAudienceList("agency store/001", { name: "Product News" });

    expect(lists.lists[0]?.signupUrl).toBe("https://custd.test/signup/list-1");
    expect(created).toEqual({
      createdAt: "2026-12-02T10:00:00Z",
      name: "Product News",
      uuid: "list-1",
    });
    expect(fetchImpl).toHaveBeenNthCalledWith(
      1,
      "http://localhost:8080/api/v1/campaign-email/audience-lists/agency%20store%2F001",
      expect.objectContaining({ method: "GET" }),
    );
    expect(fetchImpl).toHaveBeenNthCalledWith(
      2,
      "http://localhost:8080/api/v1/campaign-email/audience-lists/agency%20store%2F001",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ name: "Product News" }) }),
    );
  });
});

describe("campaign contact CSV", () => {
  it("keeps row refusals, sends raw CSV and returns the next export cursor", async () => {
    const content = "email\nmember@example.test\n";
    const refused = { imported: 0, refusals: [{ row: 2, field: "email", reason: "invalid_email" }] };
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(refused), { status: 422 }))
      .mockResolvedValueOnce(new Response(content, { headers: { "X-Custd-Next-Cursor": "next" } }));
    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "campaign-token",
      fetch: fetchImpl as unknown as typeof fetch,
    });
    const contacts = client.admin.campaignEmail;
    const company = "agency store/001";
    const bytes = new TextEncoder().encode(content);
    const path = "http://localhost:8080/api/v1/campaign-email/contacts/agency%20store%2F001";

    await expect(contacts.importContactsCSV(company, bytes)).rejects.toMatchObject({
      name: "CampaignContactCSVImportError",
      result: refused,
    });
    expect(fetchImpl).toHaveBeenNthCalledWith(
      1,
      `${path}/import`,
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ "Content-Type": "text/csv", Authorization: "Bearer campaign-token" }),
        body: bytes,
      }),
    );
    await expect(contacts.exportContactsCSV(company, "first/second")).resolves.toEqual({
      content: bytes,
      nextAfter: "next",
    });
    expect(fetchImpl).toHaveBeenNthCalledWith(
      2,
      `${path}/export?after=first%2Fsecond`,
      expect.objectContaining({
        method: "GET",
      }),
    );
  });
});

describe("campaign journeys", () => {
  const company = "agency store/001";
  const base = "http://localhost:8080/api/v1/campaign-email";
  const selection = { revision: "rev-a", values: {} };
  const draft: CampaignJourneyDraft = {
    name: "New customers",
    definition: {
      entry: { kind: "signup" },
      goal: "purchase.made",
      steps: [
        { id: "hello", kind: "send", email: selection, emailB: { revision: "rev-b", values: { name: "Sam" } } },
        { id: "pause", kind: "wait", waitHours: 24 },
        { id: "check", kind: "condition", event: "trial.started", otherwise: "done" },
        { id: "done", kind: "exit" },
      ],
    },
  };
  const journey: CampaignJourney = {
    ...draft,
    uuid: "journey/1",
    version: 2,
    running: false,
    contacts: { active: 4, completed: 3, goal: 2, withdrawn: 1, failed: 0 },
    emails: [{ stepId: "hello", version: "b", sent: 5, goals: 2, linkQuery: "utm_campaign=hello" }],
  };

  function clientAnswering(...answers: Array<[number, unknown]>) {
    const fetchImpl = vi.fn();
    for (const [status, body] of answers) {
      fetchImpl.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));
    }
    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "campaign-token",
      fetch: fetchImpl as unknown as typeof fetch,
    });
    const sent = () =>
      fetchImpl.mock.calls.map(([url, init]) => [init.method, url, init.body && JSON.parse(init.body)]);
    return { campaignEmail: client.admin.campaignEmail, sent };
  }

  it("lists, creates, saves and pauses on the company's routes", async () => {
    const { campaignEmail, sent } = clientAnswering(
      [200, { journeys: [journey] }],
      [201, journey],
      [200, journey],
      [200, journey],
    );

    expect(await campaignEmail.listJourneys(company)).toEqual({ journeys: [journey] });
    expect(await campaignEmail.createJourney(company, draft)).toEqual(journey);
    expect(await campaignEmail.saveJourney(company, journey.uuid, draft)).toEqual(journey);
    expect(await campaignEmail.runJourney(company, journey.uuid, { running: false })).toEqual(journey);

    const root = `${base}/journeys/agency%20store%2F001`;
    expect(sent()).toEqual([
      ["GET", root, undefined],
      ["POST", root, draft],
      ["PUT", `${root}/journey%2F1`, draft],
      ["PUT", `${root}/journey%2F1/running`, { running: false }],
    ]);
  });

  it("reads null lists as empty", async () => {
    const bare = { ...journey, definition: { ...draft.definition, steps: null }, emails: null };
    const { campaignEmail } = clientAnswering([200, { journeys: null }], [200, { journeys: [bare] }], [200, bare]);
    const emptied = { ...journey, definition: { ...draft.definition, steps: [] }, emails: [] };

    expect(await campaignEmail.listJourneys(company)).toEqual({ journeys: [] });
    expect(await campaignEmail.listJourneys(company)).toEqual({ journeys: [emptied] });
    expect(await campaignEmail.saveJourney(company, journey.uuid, draft)).toEqual(emptied);
  });

  it("reports a contact event by its id", async () => {
    const { campaignEmail, sent } = clientAnswering([200, { recorded: false }]);
    const event = {
      id: "0193dcde-33e0-710a-a507-55fc9a4c142b",
      email: "sample@example.test",
      name: "trial.started",
      occurredAt: "2026-12-08T10:00:00Z",
    };

    expect(await campaignEmail.recordContactEvent(company, event)).toEqual({ recorded: false });
    expect(sent()).toEqual([["POST", `${base}/contacts/agency%20store%2F001/events`, event]]);
  });

  it("supports Release 7 score entries and action steps on journey drafts", async () => {
    const actionDraft: CampaignJourneyDraft = {
      name: "Hot leads",
      definition: {
        entry: { kind: "score", minScore: 50 },
        steps: [
          { id: "qualified", kind: "condition", minScore: 75, otherwise: "notify" },
          { id: "crm", kind: "sync_crm", connectorId: "0193dcde-33e0-710a-a507-55fc9a4c142b" },
          { id: "notify", kind: "notify_slack", messageTitle: "Hot lead", messageBody: "Score reached 50" },
          { id: "hook", kind: "notify_webhook", webhookEvent: "lead.qualified" },
        ],
      },
    };
    const saved: CampaignJourney = { ...journey, ...actionDraft };
    const { campaignEmail, sent } = clientAnswering([201, saved]);

    expect(await campaignEmail.createJourney(company, actionDraft)).toEqual(saved);
    expect(sent()).toEqual([["POST", `${base}/journeys/agency%20store%2F001`, actionDraft]]);
  });
});

describe("campaign email release 6 and 7 operations", () => {
  const company = "agency store/001";
  const encodedCompany = "agency%20store%2F001";
  const base = "http://localhost:8080/api/v1/campaign-email";

  function mockClient(...answers: Array<[number, unknown]>) {
    const fetchImpl = vi.fn();
    for (const [status, body] of answers) {
      fetchImpl.mockResolvedValueOnce(
        status === 204
          ? new Response(null, { status: 204 })
          : new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }),
      );
    }
    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "campaign-token",
      fetch: fetchImpl as unknown as typeof fetch,
    });
    const sent = () =>
      fetchImpl.mock.calls.map(([url, init]) => [init.method, url, init.body && JSON.parse(init.body)]);
    return { campaignEmail: client.admin.campaignEmail, sent };
  }

  it("checks addresses and manages inbound email domains and erasure", async () => {
    const domain = {
      uuid: "dom/1",
      domain: "reply.example.test",
      companyDomain: "example.test",
      proofRecord: { type: "TXT", name: "_custd-challenge.example.test", value: "custd-domain-verification=tok" },
      emitContactEvent: true,
      deliverWebhook: true,
      retentionDays: 30,
      createdAt: "2026-12-10T00:00:00Z",
      updatedAt: "2026-12-10T00:00:00Z",
    };
    const { campaignEmail, sent } = mockClient(
      [200, { results: null }],
      [200, { domains: null }],
      [201, domain],
      [200, domain],
      [204, null],
      [200, { deleted: 2 }],
    );

    expect(await campaignEmail.checkEmailAddresses(company, { addresses: ["a@example.test"] })).toEqual({
      results: [],
    });
    expect(await campaignEmail.listInboundEmailDomains(company)).toEqual({ domains: [] });
    expect(await campaignEmail.createInboundEmailDomain(company, { domain: "reply.example.test" })).toEqual(domain);
    const unverified = await campaignEmail.verifyInboundEmailDomain(company, "dom/1");
    expect(unverified.verifiedAt).toBeUndefined();
    expect(unverified.proofRecord).toEqual(domain.proofRecord);
    expect(await campaignEmail.revokeInboundEmailDomain(company, "dom/1")).toBeUndefined();
    expect(await campaignEmail.eraseInboundEmailMessages(company, { email: "a@example.test" })).toEqual({
      deleted: 2,
    });

    expect(sent()).toEqual([
      ["POST", `${base}/address-checks/${encodedCompany}`, { addresses: ["a@example.test"] }],
      ["GET", `${base}/inbound-domains/${encodedCompany}`, undefined],
      ["POST", `${base}/inbound-domains/${encodedCompany}`, { domain: "reply.example.test" }],
      ["POST", `${base}/inbound-domains/${encodedCompany}/dom%2F1/verify`, undefined],
      ["DELETE", `${base}/inbound-domains/${encodedCompany}/dom%2F1`, undefined],
      ["POST", `${base}/inbound-messages/${encodedCompany}/erase`, { email: "a@example.test" }],
    ]);
  });

  it("manages tracking settings, tracking metrics, and message archives with optional filters", async () => {
    const settingsReq = {
      trackingEnabled: true,
      openTrackingEnabled: true,
      clickTrackingEnabled: false,
      brandedBaseUrl: "https://track.example.test",
      archiveEnabled: true,
      archiveRetentionDays: 30,
    };
    const settings = { ...settingsReq, operatorArchiveAllowed: true };
    const counts = { humanOpens: 3, automatedOpens: 1, humanClicks: 2, automatedClicks: 0 };
    const archiveDetail = {
      deliveryUuid: "del/1",
      messageUuid: "msg-1",
      templateId: "campaign",
      recipientEmail: "a@example.test",
      fromAddress: "news@example.test",
      subject: "Hello",
      compressedBytes: 120,
      sentAt: "2026-12-10T00:00:00Z",
      expiresAt: "2027-01-09T00:00:00Z",
      html: "<p>Hello</p>",
      text: "Hello",
    };
    const { campaignEmail, sent } = mockClient(
      [200, settings],
      [200, settings],
      [200, { counts, byStep: null }],
      [200, { counts, runId: "run-1", journeyId: "j-1", deliveryUuid: "d-1" }],
      [200, { items: null }],
      [200, { items: [] }],
      [200, archiveDetail],
      [200, { erasedCount: 1 }],
    );

    expect(await campaignEmail.getTrackingSettings(company)).toEqual(settings);
    expect(await campaignEmail.updateTrackingSettings(company, settingsReq)).toEqual(settings);
    expect(await campaignEmail.getTrackingMetrics(company)).toEqual({ counts, byStep: [] });
    expect(
      await campaignEmail.getTrackingMetrics(company, { deliveryUuid: "d-1", runId: "run-1", journeyId: "j-1" }),
    ).toMatchObject({ counts });
    expect(await campaignEmail.listMessageArchives(company)).toEqual({ items: [] });
    expect(
      await campaignEmail.listMessageArchives(company, { recipient: "a@example.test", deliveryUuid: "d-1" }),
    ).toEqual({ items: [] });
    expect(await campaignEmail.getMessageArchive(company, "del/1")).toEqual(archiveDetail);
    expect(await campaignEmail.eraseMessageArchives(company, { deliveryUuid: "del-1" })).toEqual({ erasedCount: 1 });

    expect(sent()).toEqual([
      ["GET", `${base}/tracking-settings/${encodedCompany}`, undefined],
      ["PUT", `${base}/tracking-settings/${encodedCompany}`, settingsReq],
      ["GET", `${base}/tracking-metrics/${encodedCompany}`, undefined],
      ["GET", `${base}/tracking-metrics/${encodedCompany}?deliveryUuid=d-1&runId=run-1&journeyId=j-1`, undefined],
      ["GET", `${base}/archives/${encodedCompany}`, undefined],
      ["GET", `${base}/archives/${encodedCompany}?recipient=a%40example.test&deliveryUuid=d-1`, undefined],
      ["GET", `${base}/archives/${encodedCompany}/del%2F1`, undefined],
      ["POST", `${base}/archives/${encodedCompany}/erase`, { deliveryUuid: "del-1" }],
    ]);
  });

  it("manages lead score rules, lead scores, CRM connectors, and sync deliveries", async () => {
    const ruleReq = {
      name: "Demo booked",
      triggerKind: "event" as const,
      eventName: "demo.booked",
      points: 20,
    };
    const rule = {
      ...ruleReq,
      uuid: "rule/1",
      enabled: true,
      createdAt: "2026-12-10T00:00:00Z",
      updatedAt: "2026-12-10T00:00:00Z",
    };
    const connReq = {
      name: "Sales CRM",
      endpointUrl: "https://crm.example.test/sync",
      fieldMapping: { email: "email" },
    };
    const connector = {
      uuid: "conn/1",
      name: "Sales CRM",
      endpointUrl: "https://crm.example.test/sync",
      authHeaderName: "Authorization",
      hasCredential: true,
      fieldMapping: { email: "email" },
      enabled: true,
      createdAt: "2026-12-10T00:00:00Z",
      updatedAt: "2026-12-10T00:00:00Z",
    };
    const delivery = {
      uuid: "sync-1",
      connectorId: "conn/1",
      idempotencyKey: "key-1",
      email: "a@example.test",
      payloadHash: "hash-1",
      state: "pending" as const,
      attemptCount: 0,
      createdAt: "2026-12-10T00:00:00Z",
      updatedAt: "2026-12-10T00:00:00Z",
    };
    const { campaignEmail, sent } = mockClient(
      [200, { rules: null }],
      [201, rule],
      [200, rule],
      [204, null],
      [200, { scores: null }],
      [200, { scores: [{ email: "a@example.test", score: 20, updatedAt: "2026-12-10T00:00:00Z" }] }],
      [200, { connectors: null }],
      [201, connector],
      [200, connector],
      [200, { ...connector, revokedAt: "2026-12-10T02:00:00Z" }],
      [202, delivery],
      [200, { deliveries: null }],
      [200, { deliveries: [delivery] }],
    );

    expect(await campaignEmail.listLeadScoreRules(company)).toEqual({ rules: [] });
    expect(await campaignEmail.createLeadScoreRule(company, ruleReq)).toEqual(rule);
    expect(await campaignEmail.updateLeadScoreRule(company, "rule/1", ruleReq)).toEqual(rule);
    expect(await campaignEmail.deleteLeadScoreRule(company, "rule/1")).toBeUndefined();
    expect(await campaignEmail.listLeadScores(company)).toEqual({ scores: [] });
    expect(await campaignEmail.listLeadScores(company, { email: "a@example.test", limit: 10 })).toEqual({
      scores: [{ email: "a@example.test", score: 20, updatedAt: "2026-12-10T00:00:00Z" }],
    });
    expect(await campaignEmail.listCRMConnectors(company)).toEqual({ connectors: [] });
    expect(await campaignEmail.createCRMConnector(company, connReq)).toEqual(connector);
    expect(await campaignEmail.updateCRMConnector(company, "conn/1", connReq)).toEqual(connector);
    expect(await campaignEmail.revokeCRMConnector(company, "conn/1")).toMatchObject({
      revokedAt: "2026-12-10T02:00:00Z",
    });
    expect(
      await campaignEmail.queueCRMSync(company, "conn/1", { email: "a@example.test", idempotencyKey: "key-1" }),
    ).toEqual(delivery);
    expect(await campaignEmail.listCRMSyncDeliveries(company, "conn/1")).toEqual({ deliveries: [] });
    expect(await campaignEmail.listCRMSyncDeliveries(company, "conn/1", { limit: 5 })).toEqual({
      deliveries: [delivery],
    });

    expect(sent()).toEqual([
      ["GET", `${base}/lead-scoring/rules/${encodedCompany}`, undefined],
      ["POST", `${base}/lead-scoring/rules/${encodedCompany}`, ruleReq],
      ["PUT", `${base}/lead-scoring/rules/${encodedCompany}/rule%2F1`, ruleReq],
      ["DELETE", `${base}/lead-scoring/rules/${encodedCompany}/rule%2F1`, undefined],
      ["GET", `${base}/lead-scoring/scores/${encodedCompany}`, undefined],
      ["GET", `${base}/lead-scoring/scores/${encodedCompany}?email=a%40example.test&limit=10`, undefined],
      ["GET", `${base}/crm-connectors/${encodedCompany}`, undefined],
      ["POST", `${base}/crm-connectors/${encodedCompany}`, connReq],
      ["PUT", `${base}/crm-connectors/${encodedCompany}/conn%2F1`, connReq],
      ["POST", `${base}/crm-connectors/${encodedCompany}/conn%2F1/revoke`, undefined],
      [
        "POST",
        `${base}/crm-connectors/${encodedCompany}/conn%2F1/sync`,
        { email: "a@example.test", idempotencyKey: "key-1" },
      ],
      ["GET", `${base}/crm-connectors/${encodedCompany}/conn%2F1/deliveries`, undefined],
      ["GET", `${base}/crm-connectors/${encodedCompany}/conn%2F1/deliveries?limit=5`, undefined],
    ]);
  });
});
