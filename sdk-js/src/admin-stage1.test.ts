import { beforeEach, describe, expect, it, vi } from "vitest";
import { type AdminAuditListOptions, CustdClient, type PackDefinition } from "./index";

beforeEach(() => {
  vi.restoreAllMocks();
});

function mockFetch(responses: { status: number; body: string }[]): typeof fetch {
  const queue = [...responses];
  const fn = vi.fn(async () => {
    const next = queue.shift();
    if (!next) {
      throw new Error("unexpected fetch call");
    }
    return new Response(next.status === 204 ? null : next.body, {
      status: next.status,
      headers: { "Content-Type": "application/json" },
    });
  });
  return fn as unknown as typeof fetch;
}

function newClient(fetchMock: typeof fetch): CustdClient {
  globalThis.fetch = fetchMock;
  return new CustdClient({
    baseUrl: "http://localhost:8080",
    getToken: () => "admin-token",
  });
}

const reportingPackDefinition: PackDefinition = {
  key: "security",
  displayName: "Security",
  owner: "platform",
  version: 1,
  enabled: true,
  eventTypes: ["login.success"],
  metrics: [{ key: "events", label: "Events", kind: "count", calculation: "count" }],
  dimensions: [],
  templates: [
    {
      name: "security_overview",
      allowedMetrics: ["events"],
      sourceModes: ["auto"],
      maxRows: 100,
      eventTypes: ["login.success"],
      aggregation: "count",
    },
  ],
  trust: { safeFields: [], redactionGuard: [] },
  proof: {
    key: "security-proof",
    templates: ["security_overview"],
    safeMetadataFields: [],
    forbiddenFields: [],
    outputLayout: "summary",
  },
};

describe("admin privacy", () => {
  it("round-trips privacy rules and identifiers", async () => {
    const fetchMock = mockFetch([
      { status: 200, body: JSON.stringify({ companySlug: "acme", enabled: true, applyMode: "ingest", rules: null }) },
      {
        status: 200,
        body: JSON.stringify({
          companySlug: "acme",
          enabled: true,
          applyMode: "ingest",
          rules: [{ fieldPath: "payload.email", action: "hash", enabled: true }],
        }),
      },
      {
        status: 201,
        body: JSON.stringify({
          identifierId: "id-1",
          internalIdHash: "$2a$prefix",
          internalIdHashPrefix: "prefix",
          saltVersion: 2,
          createdAt: "2026-07-23T12:00:00Z",
        }),
      },
      {
        status: 200,
        body: JSON.stringify({
          companySlug: "acme",
          mappings: [
            {
              identifierId: "id-1",
              internalIdHash: "$2a$prefix",
              internalIdHashPrefix: "prefix",
              saltVersion: 2,
              createdAt: "2026-07-23T12:00:00Z",
            },
          ],
        }),
      },
    ]);
    const client = newClient(fetchMock);

    const rules = await client.admin.privacy.getRules();
    expect(rules.companySlug).toBe("acme");
    expect(rules.rules).toEqual([]);

    const updated = await client.admin.privacy.setRules({
      companySlug: "acme",
      enabled: true,
      applyMode: "ingest",
      rules: [{ fieldPath: "payload.email", action: "hash", enabled: true }],
    });
    expect(updated.rules[0]?.action).toBe("hash");

    const mapped = await client.admin.privacy.mapIdentifier("acme", { externalId: "external-secret" });
    expect(mapped.internalIdHashPrefix).toBe("prefix");

    const list = await client.admin.privacy.listIdentifierMappings("acme");
    expect(list.mappings[0]?.identifierId).toBe("id-1");

    const urls = (fetchMock as unknown as { mock: { calls: string[][] } }).mock.calls.map((c) => c[0]);
    expect(urls).toEqual([
      "http://localhost:8080/api/v1/admin/privacy/rules",
      "http://localhost:8080/api/v1/admin/privacy/rules",
      "http://localhost:8080/api/v1/admin/privacy/identifiers/acme/map",
      "http://localhost:8080/api/v1/admin/privacy/identifiers/acme",
    ]);
  });
});

describe("admin retention", () => {
  it("covers list, upsert, get, delete", async () => {
    const policy = {
      id: 7,
      scope: "tenant",
      retentionClass: "raw",
      maxAgeSeconds: 15_552_000,
      precedence: 100,
      legalHold: false,
      effectiveAt: "2026-07-23T00:00:00Z",
      lastAffectedCounts: null,
    };
    const fetchMock = mockFetch([
      { status: 200, body: JSON.stringify({ policies: [policy] }) },
      { status: 200, body: JSON.stringify(policy) },
      { status: 200, body: JSON.stringify({ policies: null }) },
      { status: 204, body: "" },
    ]);
    const client = newClient(fetchMock);

    const list = await client.admin.retention.list();
    expect(list.policies[0]?.retentionClass).toBe("raw");
    const upserted = await client.admin.retention.upsert("acme", {
      scope: "tenant",
      retentionClass: "raw",
      maxAgeSeconds: 15_552_000,
      precedence: 100,
      legalHold: false,
    });
    expect(upserted.maxAgeSeconds).toBe(15_552_000);
    expect(upserted.lastAffectedCounts).toEqual({});
    const got = await client.admin.retention.get("acme");
    expect(got.policies).toEqual([]);
    await client.admin.retention.delete("acme");
    const calls = (fetchMock as unknown as { mock: { calls: [string, { method?: string }][] } }).mock.calls;
    const urls = calls.map((c) => `${c[1]?.method ?? ""} ${c[0]}`);
    expect(urls).toEqual([
      "GET http://localhost:8080/api/v1/admin/retention/policies",
      "PUT http://localhost:8080/api/v1/admin/retention/policies/acme",
      "GET http://localhost:8080/api/v1/admin/retention/policies/acme",
      "DELETE http://localhost:8080/api/v1/admin/retention/policies/acme",
    ]);
  });
});

describe("admin storage alerts", () => {
  it("lists, creates, deletes tenant rules", async () => {
    const fetchMock = mockFetch([
      {
        status: 200,
        body: JSON.stringify({
          rules: [
            {
              ruleId: "rule-1",
              tenantSlug: "acme",
              metric: "ingest_bytes",
              thresholdPercent: 80,
              channel: "slack",
              enabled: true,
            },
          ],
        }),
      },
      {
        status: 201,
        body: JSON.stringify({
          ruleId: "rule-2",
          tenantSlug: "acme",
          metric: "ingest_bytes",
          thresholdPercent: 90,
          enabled: true,
        }),
      },
      {
        status: 200,
        body: JSON.stringify({
          tenantSlug: "acme",
          effectiveAt: "2026-08-23T00:00:00Z",
          gracePeriodDays: 7,
          reason: "client cancelled",
          status: "cancelled",
        }),
      },
    ]);
    const client = newClient(fetchMock);

    const list = await client.admin.storageAlerts.listRules("acme");
    expect(list.rules[0]?.ruleId).toBe("rule-1");
    const created = await client.admin.storageAlerts.createRule("acme", {
      metric: "ingest_bytes",
      thresholdPercent: 90,
      enabled: true,
    });
    expect(created.ruleId).toBe("rule-2");
    await client.admin.storageAlerts.deleteRule("acme", "rule-1");
  });
});

describe("admin audit", () => {
  it("lists events with query, fetches one event, lists reporting-pack events", async () => {
    const fetchMock = mockFetch([
      {
        status: 200,
        body: JSON.stringify({
          events: [
            {
              eventId: "01957abc-0000-7000-8000-000000000001",
              tenantSlug: "acme",
              action: "tenant.create",
              actorId: "private-user-id",
              actorReference: "actor-0123456789ab",
              actorKind: "user",
              actorDisplayName: "Admin User",
              actorRoles: ["tenant-admin"],
              resourceType: "tenant",
              resourceId: "acme",
              outcome: "success",
              correlationId: "req-1",
              operationId: "op-1",
              changes: [{ field: "enabled", before: false, after: true }],
              details: { safe: "value" },
              network: { ipAddress: "10.0.0.1", ipAddressState: "available", userAgentState: "redacted" },
              ipAddress: "legacy-sensitive",
              metadata: "sensitive",
              createdAt: "2026-07-23T12:00:00Z",
            },
          ],
          nextCursor: { cursor: "next" },
          coverageBeginsAt: "2026-07-01T00:00:00Z",
          retention: {
            eventMaxAgeSeconds: 31536000,
            ipAddressMaxAgeSeconds: 15552000,
            userAgentMaxAgeSeconds: 7776000,
          },
        }),
      },
      {
        status: 200,
        body: JSON.stringify({
          eventId: "01957abc-0000-7000-8000-000000000001",
          tenantSlug: "acme",
          action: "tenant.create",
          actorReference: "actor-0123456789ab",
          actorKind: "user",
          actorDisplayName: "Admin User",
          actorRoles: ["tenant-admin"],
          resourceType: "tenant",
          resourceId: "acme",
          outcome: "success",
          correlationId: "req-1",
          operationId: "op-1",
          changes: [{ field: "enabled", before: false, after: true }],
          details: { safe: "value" },
          network: { ipAddressState: "redacted", userAgent: "Mozilla/5.0", userAgentState: "available" },
          ipAddress: "legacy-sensitive",
          metadata: "sensitive",
          createdAt: "2026-07-23T12:00:00Z",
        }),
      },
      { status: 200, body: "eventId,tenantSlug\n01957abc-0000-7000-8000-000000000001,acme\n" },
      {
        status: 200,
        body: JSON.stringify({
          events: [
            {
              action: "draft_created",
              actorId: "private-user-id",
              actorReference: "actor-0123456789ab",
              actorDisplayName: "Admin User",
              resourceType: "reporting_pack",
              resourceId: "42",
              packKey: "security",
              createdAt: "2026-07-23T12:00:00Z",
            },
          ],
        }),
      },
    ]);
    const client = newClient(fetchMock);

    const options: AdminAuditListOptions = {
      scope: "global",
      companySlug: "acme",
      affectedTenantSlug: "acme",
      since: "2026-07-01T00:00:00Z",
      until: "2026-08-01T00:00:00Z",
      actorKind: "user",
      actorReference: "actor-0123456789ab",
      action: "tenant.create",
      resourceType: "tenant",
      resourceId: "acme",
      outcome: "success",
      correlationId: "req-1",
      environmentId: "environment-1",
      changesOnly: true,
      limit: 50,
      cursor: "next",
    };
    const events = await client.admin.audit.listEvents(options);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("&environmentId=environment-1&changesOnly=true&limit=50&cursor=next"),
      expect.objectContaining({ method: "GET" }),
    );
    expect(events.nextCursor.cursor).toBe("next");
    expect(events.coverageBeginsAt).toBe("2026-07-01T00:00:00Z");
    expect(events.retention?.eventMaxAgeSeconds).toBe(31536000);
    expect(events.events[0]?.actorReference).toBe("actor-0123456789ab");
    expect(events.events[0]).not.toHaveProperty("actorId");
    expect(events.events[0]?.actorDisplayName).toBe("Admin User");
    expect(events.events[0]?.actorRoles).toEqual(["tenant-admin"]);
    expect(events.events[0]?.outcome).toBe("success");
    expect(events.events[0]?.correlationId).toBe("req-1");
    expect(events.events[0]?.operationId).toBe("op-1");
    expect(events.events[0]?.changes?.[0]?.after).toBe(true);
    expect(events.events[0]?.network?.ipAddressState).toBe("available");
    expect(events.events[0]).not.toHaveProperty("ipAddress");
    expect(events.events[0]?.details?.safe).toBe("value");
    const one = await client.admin.audit.getEvent("01957abc-0000-7000-8000-000000000001", {
      scope: "tenant",
      companySlug: "acme",
    });
    expect(one.eventId).toBe("01957abc-0000-7000-8000-000000000001");
    expect(one).not.toHaveProperty("metadata");
    const exported = await client.admin.audit.exportEvents({ ...options }, "csv");
    expect(exported.contentType).toBe("application/json");
    expect(await new Response(exported.body).text()).toBe(
      "eventId,tenantSlug\n01957abc-0000-7000-8000-000000000001,acme\n",
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:8080/api/v1/admin/audit/events/export?scope=global&companySlug=acme&affectedTenantSlug=acme&since=2026-07-01T00%3A00%3A00Z&until=2026-08-01T00%3A00%3A00Z&actorKind=user&actorReference=actor-0123456789ab&action=tenant.create&resourceType=tenant&resourceId=acme&outcome=success&correlationId=req-1&environmentId=environment-1&changesOnly=true&format=csv",
      expect.objectContaining({ method: "GET" }),
    );
    const rpEvents = await client.admin.audit.listReportingPackEvents("security");
    expect(rpEvents.events[0]?.actorReference).toBe("actor-0123456789ab");
    expect(rpEvents.events[0]).not.toHaveProperty("actorId");
    expect(rpEvents.events[0]?.packKey).toBe("security");
  });

  it("rejects a response with a non-UUID eventId", async () => {
    const fetchMock = mockFetch([
      { status: 200, body: JSON.stringify({ events: [{ eventId: "ev-1" }], nextCursor: { cursor: "" } }) },
    ]);
    const client = newClient(fetchMock);

    await expect(client.admin.audit.listEvents()).rejects.toThrow("eventId must be a UUID");
  });
});

describe("admin offboarding", () => {
  it("covers schedule, list, get, cancel, request lifecycle", async () => {
    const fetchMock = mockFetch([
      {
        status: 200,
        body: JSON.stringify({
          tenantSlug: "acme",
          effectiveAt: "2026-08-23T00:00:00Z",
          gracePeriodDays: 7,
          reason: "client request",
          status: "scheduled",
        }),
      },
      {
        status: 200,
        body: JSON.stringify({
          schedules: [
            {
              tenantSlug: "acme",
              effectiveAt: "2026-08-23T00:00:00Z",
              gracePeriodDays: 7,
              reason: "client request",
              status: "scheduled",
            },
          ],
        }),
      },
      {
        status: 200,
        body: JSON.stringify({
          tenantSlug: "acme",
          effectiveAt: "2026-08-23T00:00:00Z",
          gracePeriodDays: 7,
          reason: "client request",
          status: "scheduled",
        }),
      },
      {
        status: 200,
        body: JSON.stringify({
          tenantSlug: "acme",
          effectiveAt: "2026-08-23T00:00:00Z",
          gracePeriodDays: 7,
          reason: "client cancelled",
          status: "cancelled",
        }),
      },
      {
        status: 201,
        body: JSON.stringify({
          requestUuid: "req-1",
          state: "preview",
          requestedAt: "2026-07-23T12:00:00Z",
        }),
      },
      {
        status: 200,
        body: JSON.stringify({
          requestUuid: "req-1",
          state: "preview",
          requestedAt: "2026-07-23T12:00:00Z",
        }),
      },
      {
        status: 200,
        body: JSON.stringify({ requestUuid: "req-1", state: "cancelled", requestedAt: "2026-07-23T12:00:00Z" }),
      },
    ]);
    const client = newClient(fetchMock);

    const scheduled = await client.admin.offboarding.schedule({
      tenantSlug: "acme",
      effectiveAt: "2026-08-23T00:00:00Z",
      gracePeriodDays: 7,
      reason: "client request",
    });
    expect(scheduled.tenantSlug).toBe("acme");
    const list = await client.admin.offboarding.listSchedules();
    expect(list.schedules).toHaveLength(1);
    const fetched = await client.admin.offboarding.getSchedule("acme");
    expect(fetched.tenantSlug).toBe("acme");
    const cancelled = await client.admin.offboarding.cancelSchedule("acme", { reason: "client cancelled" });
    expect(cancelled.status).toBe("cancelled");
    const requested = await client.admin.offboarding.requestOffboarding({ confirmation: "acme" });
    expect(requested.requestUuid).toBe("req-1");
    const req = await client.admin.offboarding.getRequest("req-1");
    expect(req.requestUuid).toBe("req-1");
    await client.admin.offboarding.cancelRequest("req-1", { reason: "client_request_cancelled" });
  });
});

describe("admin reporting packs", () => {
  it("covers draft list/get/create/update, validate, preview, publish, restart, generation, status, rollback, rollup-provenance", async () => {
    const fetchMock = mockFetch([
      {
        status: 200,
        body: JSON.stringify({
          drafts: [
            {
              id: 42,
              revision: 1,
              definition: { key: "security", displayName: "Security", enabled: true, eventTypes: ["login.success"] },
            },
          ],
        }),
      },
      {
        status: 200,
        body: JSON.stringify({
          id: 42,
          revision: 1,
          definition: { key: "security", displayName: "Security", enabled: true, eventTypes: ["login.success"] },
        }),
      },
      {
        status: 201,
        body: JSON.stringify({
          id: 43,
          revision: 1,
          definition: { key: "security", displayName: "Security", enabled: true, eventTypes: ["login.success"] },
        }),
      },
      {
        status: 200,
        body: JSON.stringify({
          id: 43,
          revision: 2,
          definition: { key: "security", displayName: "Security v2", enabled: true, eventTypes: ["login.success"] },
        }),
      },
      { status: 200, body: JSON.stringify({ valid: true }) },
      {
        status: 200,
        body: JSON.stringify({
          data: {
            buckets: [],
            value: { value: 1, unit: "count", sampleCount: 1, dataSufficiency: "complete", complete: true },
            queryDurationMs: 1,
            snapshotAgeMs: 0,
            eventLagP95Ms: 0,
          },
        }),
      },
      {
        status: 200,
        body: JSON.stringify({
          id: 99,
          generationNumber: 7,
          sourceDraftId: 43,
          definition: { key: "security", displayName: "Security" },
          state: "publishing",
          createdAt: "2026-07-23T12:00:00Z",
        }),
      },
      {
        status: 200,
        body: JSON.stringify({
          id: 43,
          revision: 4,
          definition: { key: "security", displayName: "Security" },
          createdAt: "2026-07-23T12:00:00Z",
          updatedAt: "2026-07-23T12:05:00Z",
        }),
      },
      {
        status: 200,
        body: JSON.stringify({
          id: 99,
          generationNumber: 7,
          sourceDraftId: 43,
          definition: { key: "security", displayName: "Security" },
          state: "published",
        }),
      },
      {
        status: 200,
        body: JSON.stringify({
          generation: { id: 99, generationNumber: 7, packKey: "security", state: "published" },
          acknowledgements: [
            { accepted: true, consumer: "tracklab", observedAt: "2026-07-23T12:00:00Z", observedGenerationId: 99 },
          ],
        }),
      },
      {
        status: 202,
        body: JSON.stringify({
          id: 101,
          generationNumber: 9,
          sourceDraftId: 43,
          definition: { key: "security", displayName: "Security" },
          state: "rolling_back",
          createdAt: "2026-07-23T12:10:00Z",
        }),
      },
      {
        status: 200,
        body: JSON.stringify({
          generationId: 99,
          definitionFingerprint: "abc",
          tenantSlug: "acme",
          materializations: [{ status: "ready", definitionFingerprint: "abc", sourceCoverageCount: 12 }],
        }),
      },
    ]);
    const client = newClient(fetchMock);

    const drafts = await client.admin.reportingPacks.listDrafts();
    expect(drafts.drafts[0]?.id).toBe(42);
    const draft = await client.admin.reportingPacks.getDraft("42");
    expect(draft.id).toBe(42);
    const created = await client.admin.reportingPacks.createDraft({
      definition: reportingPackDefinition,
    });
    expect(created.id).toBe(43);
    const updated = await client.admin.reportingPacks.updateDraft("43", {
      definition: { ...reportingPackDefinition, displayName: "Security v2" },
      expectedRevision: 1,
    });
    expect(updated.revision).toBe(2);
    const validated = await client.admin.reportingPacks.validate({
      definition: { ...reportingPackDefinition, eventTypes: [] },
    });
    expect(validated.valid).toBe(true);
    const previewed = await client.admin.reportingPacks.preview({
      definition: { ...reportingPackDefinition, eventTypes: [] },
      tenantSlug: "acme",
      query: { template: "count", metrics: ["events"] },
    });
    expect(previewed.data.value.value).toBe(1);
    const published = await client.admin.reportingPacks.publish("43");
    expect(published.state).toBe("publishing");
    const restarted = await client.admin.reportingPacks.restart("43");
    expect(restarted.revision).toBe(4);
    const got = await client.admin.reportingPacks.getGeneration("99");
    expect(got.state).toBe("published");
    const status = await client.admin.reportingPacks.getGenerationStatus("99");
    expect(status.generation.packKey).toBe("security");
    const rolledBack = await client.admin.reportingPacks.rollbackGeneration("99");
    expect(rolledBack.generationNumber).toBe(9);
    const provenance = await client.admin.reportingPacks.getRollupProvenance("99");
    expect(provenance.materializations[0]?.sourceCoverageCount).toBe(12);
  });
});

describe("admin oauth updateScopes + admin schema audit/validate/dryRun/enable", () => {
  it("PATCHes /scopes and round-trips schema action endpoints", async () => {
    const fetchMock = mockFetch([
      {
        status: 200,
        body: JSON.stringify({ clientId: "custd-acme", companySlug: "acme", scopes: ["events.write", "events.read"] }),
      },
      { status: 200, body: JSON.stringify({ valid: true, issues: [], suggestedAction: "register" }) },
      { status: 204, body: "" },
      { status: 200, body: JSON.stringify({ passed: 3, failed: 0, issues: [] }) },
      {
        status: 200,
        body: JSON.stringify({
          schemas: [
            {
              tenantSlug: "acme",
              eventTypeSlug: "courib.delivery.created",
              version: "1.0.0",
              dialect: "jsonschema",
              schemaChecksum: "sha256:abc",
              class: "compatible",
              recommendedAction: "none",
              issueCodes: null,
              legacyCompile: { valid: true, issues: null },
              sharedCompile: { valid: true, issues: null },
              exampleValidation: { discovered: 1, run: 1, sameAccept: 1, sameReject: 0, deltas: 0, issueCodes: null },
            },
          ],
          summary: { total: 1, compatible: 1, needsMigration: 0, blocked: 0 },
        }),
      },
    ]);
    const client = newClient(fetchMock);

    const updated = await client.admin.oauthClients.updateScopes("custd-acme", {
      profile: "standard",
      scopes: ["events.write", "events.read"],
    });
    // OAuthClient shape is deliberately write-key-free; assert it stays that way.
    expect(updated).not.toHaveProperty("clientSecret");

    const validated = await client.admin.schemas.validate({
      tenantSlug: "acme",
      eventTypeSlug: "courib.delivery.created",
      dialect: "jsonschema",
      schemaJson: "{}",
    });
    expect(validated.suggestedAction).toBe("register");

    await client.admin.schemas.enableVersion("acme", "courib.delivery.created", {
      tenantSlug: "acme",
      eventTypeSlug: "courib.delivery.created",
      version: "1.0.0",
    });
    const dryRun = await client.admin.schemas.dryRun("acme", "courib.delivery.created", {
      tenantSlug: "acme",
      eventTypeSlug: "courib.delivery.created",
      dialect: "jsonschema",
      schemaJson: "{}",
      samples: [],
    });
    expect(dryRun.passed).toBe(3);

    const audit = await client.admin.schemas.audit();
    expect(audit.schemas[0]?.version).toBe("1.0.0");
    expect(audit.schemas[0]?.issueCodes).toEqual([]);
    expect(audit.summary.compatible).toBe(1);
  });
});

describe("admin oauth client roles", () => {
  it("creates with roles and PUTs /roles, sending capabilities only when set", async () => {
    const client = {
      clientId: "acme-reader",
      companySlug: "acme",
      scopes: [],
      profile: "",
      roles: ["tenant_analyst"],
      permissions: ["events.read"],
    };
    const fetchMock = mockFetch([
      { status: 201, body: JSON.stringify({ ...client, clientSecret: "secret" }) },
      { status: 200, body: JSON.stringify(client) },
      { status: 200, body: JSON.stringify(client) },
    ]);
    const custd = newClient(fetchMock);
    const calls = (fetchMock as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls;

    await custd.admin.oauthClients.create({
      clientId: "acme-reader",
      companySlug: "acme",
      roles: ["tenant_analyst"],
      permissions: ["events.read"],
    });
    expect(JSON.parse(String(calls[0]?.[1].body))).toMatchObject({
      roles: ["tenant_analyst"],
      permissions: ["events.read"],
    });

    const updated = await custd.admin.oauthClients.setRoles("acme-reader", {
      roles: ["tenant_analyst"],
      permissions: ["events.read"],
    });
    expect(updated.roles).toEqual(["tenant_analyst"]);
    expect(updated.permissions).toEqual(["events.read"]);
    expect(String(calls[1]?.[0])).toBe("http://localhost:8080/api/v1/admin/oauth-clients/acme-reader/roles");
    expect(calls[1]?.[1].method).toBe("PUT");
    expect(JSON.parse(String(calls[1]?.[1].body))).toEqual({ roles: ["tenant_analyst"], permissions: ["events.read"] });

    await custd.admin.oauthClients.setRoles("acme-reader", { roles: ["tenant_analyst"], capabilities: [] });
    expect(JSON.parse(String(calls[2]?.[1].body))).toEqual({ roles: ["tenant_analyst"], capabilities: [] });
  });
});

describe("provisioning reservations", () => {
  it("covers reserve, list, claim, release", async () => {
    const fetchMock = mockFetch([
      {
        status: 201,
        body: JSON.stringify({
          producerSlug: "webhook",
          parentCompanySlug: "acme",
          status: "reserved",
          reservedAt: "2026-07-23T12:00:00Z",
          expiresAt: "2026-07-23T12:05:00Z",
          maxTtlSeconds: 300,
        }),
      },
      {
        status: 200,
        body: JSON.stringify({
          reservations: [{ producerSlug: "webhook", parentCompanySlug: "acme", status: "reserved" }],
        }),
      },
      {
        status: 200,
        body: JSON.stringify({
          producerSlug: "webhook",
          parentCompanySlug: "acme",
          status: "claimed",
          claimedByClientId: "custd-acme-webhook",
        }),
      },
      { status: 204, body: "" },
    ]);
    const client = newClient(fetchMock);

    const reserved = await client.provisioning.reservations.reserve("acme", {
      producerSlug: "webhook",
      ttlSeconds: 300,
    });
    expect(reserved.status).toBe("reserved");
    const list = await client.provisioning.reservations.list("acme");
    expect(list.reservations[0]?.producerSlug).toBe("webhook");
    const claimed = await client.provisioning.reservations.claim("acme", "webhook", {
      claimedByClientId: "custd-acme-webhook",
    });
    expect(claimed.status).toBe("claimed");
    await client.provisioning.reservations.release("acme", "webhook");
  });
});
