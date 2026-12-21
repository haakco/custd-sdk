import { beforeEach, describe, expect, it, vi } from "vitest";
import { CustdClient } from "./index";

beforeEach(() => {
  vi.restoreAllMocks();
});

describe("CustdClient provisioning", () => {
  it("creates a broker client from Custd provisioning environment", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: "broker-token", expires_in: 300 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            clientId: "custd-agency-store-001-webhook",
            clientSecret: "once",
            companySlug: "agency-store-001",
            producerSlug: "webhook",
            scopes: ["reporting:read", "reporting:subject-insight"],
          }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        ),
      );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const client = CustdClient.fromBrokerEnv({
      CUSTD_PROVISIONING_ENDPOINT: "https://custd.com/api/v1/managed-audit/provision",
      CUSTD_PROVISIONING_TOKEN_URL: "https://login.custd.com/oauth2/token",
      CUSTD_PROVISIONING_AUDIENCE: "custd",
      CUSTD_PROVISIONING_CLIENT_ID: "awthy-hub-broker-prod",
      CUSTD_PROVISIONING_CLIENT_SECRET: "broker-secret",
    });

    const created = await client.provisioning.producers.provision({
      companySlug: "agency-store-001",
      producerSlug: "webhook",
      scopeTemplate: "managed-audit-reporting-subject-insight",
    });

    const tokenBody = new URLSearchParams(String(fetchMock.mock.calls[0][1]?.body ?? ""));
    expect(fetchMock.mock.calls[0][0]).toBe("https://login.custd.com/oauth2/token");
    expect(fetchMock.mock.calls[0][1]?.headers).toEqual({
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: "Basic YXd0aHktaHViLWJyb2tlci1wcm9kOmJyb2tlci1zZWNyZXQ=",
    });
    expect(tokenBody.get("grant_type")).toBe("client_credentials");
    expect(tokenBody.get("client_id")).toBeNull();
    expect(tokenBody.get("client_secret")).toBeNull();
    expect(tokenBody.get("audience")).toBe("custd");
    expect(tokenBody.get("scope")).toBe("admin producers.provision");
    expect(fetchMock.mock.calls[1][0]).toBe("https://custd.com/api/v1/producer-provisioning");
    expect(fetchMock.mock.calls[1][1]?.headers.Authorization).toBe("Bearer broker-token");
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body ?? "")).scopeTemplate).toBe(
      "managed-audit-reporting-subject-insight",
    );
    expect(created.scopes).toEqual(["reporting:read", "reporting:subject-insight"]);
  });

  it("creates, lists, and revokes data spaces through public provisioning APIs", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            slug: "agency-store-001",
            companyName: "Agency Store 001",
            parentCompanySlug: "agency",
            enabled: true,
          }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            dataSpaces: [],
            entitlement: {
              enabled: true,
              activeDataSpaces: 0,
              maxActiveDataSpaces: 5,
              maxActiveProducersPerDataSpace: 3,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const client = new CustdClient({ baseUrl: "http://localhost:8080", getToken: () => "broker-token" });

    const created = await client.provisioning.dataSpaces.create({
      slug: "agency-store-001",
      companyName: "Agency Store 001",
    });
    const list = await client.provisioning.dataSpaces.list();
    await client.provisioning.dataSpaces.revoke("agency store/001");

    expect(created.slug).toBe("agency-store-001");
    expect(list.entitlement.maxActiveDataSpaces).toBe(5);
    expect(fetchMock.mock.calls.map((call) => [call[0], call[1]?.method])).toEqual([
      ["http://localhost:8080/api/v1/data-spaces", "POST"],
      ["http://localhost:8080/api/v1/data-spaces", "GET"],
      ["http://localhost:8080/api/v1/data-spaces/agency%20store%2F001", "DELETE"],
    ]);
  });

  it("publishes an immutable campaign revision through its owned data space", async () => {
    const revision = "a".repeat(64);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ artifactJson: '{"subject":"Hello"}', publishedAt: "2026-12-02T10:00:00Z", revision }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const client = new CustdClient({ baseUrl: "http://localhost:8080", getToken: () => "broker-token" });

    const result = await client.provisioning.dataSpaces.publishOwnedCampaignEmailRevision("agency store/001", {
      artifactJson: '{"subject":"Hello"}',
      ownerSubject: "actor-123",
      revision,
    });

    expect(result.revision).toBe(revision);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://localhost:8080/api/v1/data-spaces/agency%20store%2F001/campaign-email-revisions",
    );
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      artifactJson: '{"subject":"Hello"}',
      ownerSubject: "actor-123",
      revision,
    });
  });

  it("previews an exact owned campaign revision without sending", async () => {
    const revision = "a".repeat(64);
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          companyUuid: "company-123",
          companySlug: "agency-store-001",
          html: "<p>Hello Ada</p>",
          subject: "Hello Ada",
          text: "Hello Ada",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const client = new CustdClient({ baseUrl: "http://localhost:8080", getToken: () => "broker-token" });

    const result = await client.provisioning.dataSpaces.previewOwnedCampaignEmailRevision(
      "agency store/001",
      revision,
      { ownerSubject: "actor-123", slots: { name: "Ada" } },
    );

    expect(result.companyUuid).toBe("company-123");
    expect(result.companySlug).toBe("agency-store-001");
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      `http://localhost:8080/api/v1/data-spaces/agency%20store%2F001/campaign-email-revisions/${revision}/preview`,
    );
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      ownerSubject: "actor-123",
      slots: { name: "Ada" },
    });
  });

  it("previews and compiles an owned campaign draft without sending", async () => {
    const revision = "a".repeat(64);
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          preview: {
            html: "<p>Hello Ada</p>",
            subject: "Hello Ada",
            text: "Hello Ada",
          },
          publication: { artifactJson: '{"subject":"Hello Ada"}', revision },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const client = new CustdClient({ baseUrl: "http://localhost:8080", getToken: () => "broker-token" });
    const request = {
      ownerSubject: "actor-123",
      source: {
        sourceFormat: "mjml",
        markup: "<mjml></mjml>",
        subject: "Hello {{name}}",
        previewText: "Preview",
        text: "Hello {{name}}",
        variables: { name: "string" },
      },
      values: { name: "Ada" },
    };

    const result = await client.provisioning.dataSpaces.previewOwnedCampaignEmailDraft("agency store/001", request);

    expect(result.preview.subject).toBe("Hello Ada");
    expect(result.publication.revision).toBe(revision);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://localhost:8080/api/v1/data-spaces/agency%20store%2F001/campaign-email-drafts/preview",
    );
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual(request);
  });

  it("provisions, lists, rotates, and revokes producers with explicit one-time secrets", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            clientId: "custd-agency-store-001-webhook",
            clientSecret: "once",
            companySlug: "agency-store-001",
            producerSlug: "webhook",
            scopes: ["events.write"],
          }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            producers: [
              {
                clientId: "custd-agency-store-001-webhook",
                companySlug: "agency-store-001",
                producerSlug: "webhook",
                scopes: ["events.write"],
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ clientId: "custd-x", clientSecret: "next", scopes: ["events.write"] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            clientId: "custd-agency-store-001-webhook",
            companySlug: "agency-store-001",
            producerSlug: "webhook",
            environment: "staging",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const client = new CustdClient({ baseUrl: "http://localhost:8080", getToken: () => "broker-token" });

    const created = await client.provisioning.producers.provision({
      companySlug: "agency-store-001",
      producerSlug: "webhook",
      scopeTemplate: "managed-audit",
    });
    const producers = await client.provisioning.producers.list("agency-store-001");
    const rotated = await client.provisioning.producers.rotateSecret("custd/agency store");
    const updated = await client.provisioning.producers.updateEnvironment("custd/agency store", "staging");
    await client.provisioning.producers.revoke("custd/agency store");

    expect(created.clientSecret).toBe("once");
    expect(producers.producers[0]?.producerSlug).toBe("webhook");
    expect(rotated.clientSecret).toBe("next");
    expect(updated.environment).toBe("staging");
    expect(fetchMock.mock.calls.map((call) => [call[0], call[1]?.method])).toEqual([
      ["http://localhost:8080/api/v1/producer-provisioning", "POST"],
      ["http://localhost:8080/api/v1/producer-provisioning?companySlug=agency-store-001", "GET"],
      ["http://localhost:8080/api/v1/producer-provisioning/custd%2Fagency%20store/rotate-secret", "POST"],
      ["http://localhost:8080/api/v1/producer-provisioning/custd%2Fagency%20store/environment", "PATCH"],
      ["http://localhost:8080/api/v1/producer-provisioning/custd%2Fagency%20store", "DELETE"],
    ]);
  });

  it("supports the site-insights-attesting producer scope template", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          clientId: "custd-agency-store-001-site",
          clientSecret: "once",
          companySlug: "agency-store-001",
          producerSlug: "site",
          scopes: ["site_domains.manage", "site_domains.attest"],
        }),
        { status: 201, headers: { "Content-Type": "application/json" } },
      ),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const client = new CustdClient({ baseUrl: "http://localhost:8080", getToken: () => "broker-token" });

    const created = await client.provisioning.producers.provision({
      companySlug: "agency-store-001",
      producerSlug: "site",
      scopeTemplate: "site-insights-attesting",
    });

    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body ?? "")).scopeTemplate).toBe("site-insights-attesting");
    expect(created.scopes).toEqual(["site_domains.manage", "site_domains.attest"]);
  });
});
