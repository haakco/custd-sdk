import { describe, expect, it, vi } from "vitest";
import { CustdClient } from "./index";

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
