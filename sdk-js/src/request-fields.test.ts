import { describe, expect, it, vi } from "vitest";
import { CustdClient } from "./index";

const env = { companySlug: "acme", projectEnvironmentUuid: "env-1" };

async function sentBody(call: (client: CustdClient) => Promise<unknown>): Promise<unknown> {
  const fetchImpl = vi.fn<typeof fetch>().mockImplementation(async () => Response.json({}));
  await call(new CustdClient({ baseUrl: "https://custd.example", getToken: () => "token", fetch: fetchImpl }));
  const body = fetchImpl.mock.calls[0]?.[1]?.body;
  return body === undefined ? undefined : JSON.parse(String(body));
}

describe("database export request", () => {
  it("sends a body only when a backup source is named", async () => {
    expect(await sentBody((c) => c.appHosting.requestDatabaseExport(env))).toBeUndefined();
    expect(await sentBody((c) => c.appHosting.requestDatabaseExport(env, undefined, "source-1"))).toEqual({
      sourceId: "source-1",
    });
  });
});

describe("optional request fields", () => {
  const webhook = { companySlug: "acme", name: "Ops", endpoint: "https://example.com/hook", enabled: true };
  const scope = { appSlug: "shop", environmentId: "env-1", eventTypes: ["app.deployed"] };
  const oauthClient = { clientId: "ci", companySlug: "acme", displayName: "CI deploys", roles: ["deployer"] };
  const run = {
    id: "run-1",
    campaign: { revision: "revision-1", values: {} },
    scheduledAt: "2026-12-23T09:00:00Z",
    audienceSegmentId: "segment-1",
  };

  it.each<[string, (client: CustdClient) => Promise<unknown>, unknown]>([
    ["webhook scope", (c) => c.admin.webhooks.create({ ...webhook, ...scope }), { ...webhook, ...scope }],
    ["OAuth client name", (c) => c.admin.oauthClients.create(oauthClient), oauthClient],
    ["campaign segment without recipients", (c) => c.admin.campaignEmail.startRun(run), run],
    [
      "GitHub callback without an installation",
      (c) => c.appHosting.completeGitHub(env, { state: "s", code: "c" }),
      { state: "s", code: "c" },
    ],
    [
      "domain check expectations",
      (c) => c.admin.siteDomains.setCheckMode("domain-1", "uptime", undefined, { statusCode: 204 }),
      { mode: "uptime", httpExpectations: { statusCode: 204 } },
    ],
    [
      "cleared producer environments",
      (c) => c.provisioning.producers.updateEnvironment("client-1", "production", []),
      { environment: "production", allowedEnvironments: [] },
    ],
    [
      "prediction resume reason",
      (c) => c.admin.predictions.resumeDefinition("acme", "definition-1", undefined, { reason: "fixed" }),
      { reason: "fixed" },
    ],
    [
      "prediction archive reason",
      (c) => c.admin.predictions.archiveDefinition("acme", "definition-1", undefined, { reason: "retired" }),
      { reason: "retired" },
    ],
  ])("sends the %s", async (_name, call, body) => {
    expect(await sentBody(call)).toEqual(body);
  });
});
