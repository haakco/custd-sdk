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
});
