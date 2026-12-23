import { describe, expect, it, vi } from "vitest";
import { ClientSetupClient } from "./admin-client-setup.js";
import type { ClientSetupManifest } from "./admin-client-setup-calls.js";
import { validateClientSetupManifest } from "./admin-client-setup-checks.js";
import type { PackDefinition } from "./index.js";

const reportingPack: PackDefinition = {
  key: "acme-pack",
  displayName: "Acme reporting",
  owner: "acme",
  version: 1,
  enabled: true,
  eventTypes: ["card-review"],
  metrics: [{ key: "card_review_count", label: "Card reviews", kind: "count", calculation: "count" }],
  dimensions: [{ key: "subject", label: "Subject", selector: "anonymousId" }],
  templates: [
    {
      name: "acme_card_review_activity",
      allowedMetrics: ["card_review_count"],
      sourceModes: ["auto"],
      maxRows: 100,
      eventTypes: ["card-review"],
      aggregation: "count",
    },
    {
      name: "acme_card_review_subject_insight",
      allowedMetrics: ["card_review_count"],
      allowedFilters: [{ dimension: "subject", operators: ["eq"] }],
      sourceModes: ["auto"],
      maxRows: 100,
      eventTypes: ["card-review"],
      aggregation: "count",
      subjectScope: { required: true, dimension: "subject" },
    },
  ],
  trust: { safeFields: ["coverage.status"], redactionGuard: ["email"] },
  proof: {
    key: "acme-card-review-proof",
    templates: ["acme_card_review_activity", "acme_card_review_subject_insight"],
    safeMetadataFields: ["coverage.status"],
    forbiddenFields: ["email"],
    outputLayout: "summary",
  },
  identity: { subject: { selector: "anonymousId", type: "string" } },
};

describe("client setup reporting-pack manifests", () => {
  it("sends reporting packs through the one manifest apply endpoint", async () => {
    const manifest: ClientSetupManifest = {
      reportingPacks: [{ definition: reportingPack, expectedRevision: 3 }],
    };
    const request = vi.fn().mockResolvedValue({ ready: false });
    const client = new ClientSetupClient(request);

    await client.apply("acme/tenant", manifest, { idempotencyKey: "setup-acme-1" });

    expect(request).toHaveBeenCalledWith("PUT", "/admin/tenant-manifest/acme%2Ftenant", manifest, {
      idempotencyKey: "setup-acme-1",
    });
  });

  // The platform serialises the whole identity block, so a pack it exports carries all five
  // selectors with the unset ones empty. Requiring a non-empty selector for every present key
  // rejected the platform's own output, which meant an exported pack could not be sent back
  // through a setup manifest.
  it("accepts the platform's identity serialisation, where unset selectors are empty", () => {
    const definition: PackDefinition = {
      ...reportingPack,
      identity: {
        subject: { selector: "anonymousId", type: "string" },
        session: { selector: "", type: "" },
        entity: { selector: "", type: "" },
        cohort: { selector: "", type: "" },
        correlation: { selector: "", type: "" },
      },
    };
    expect(() => validateClientSetupManifest({ reportingPacks: [{ definition }] })).not.toThrow();
  });

  it("refuses an Avro schema, which the platform cannot check events against", () => {
    const manifest = {
      schemas: [
        { eventTypeSlug: "checkout", version: "1.0.0", schemaJson: { type: "record" }, dialect: "avro", enabled: true },
      ],
    } as unknown as ClientSetupManifest;
    expect(() => validateClientSetupManifest(manifest)).toThrow(/dialect is unsupported/);
  });

  it("still rejects an identity selector that is only half configured", () => {
    const definition: PackDefinition = {
      ...reportingPack,
      identity: { subject: { selector: "anonymousId", type: "" } },
    };
    expect(() => validateClientSetupManifest({ reportingPacks: [{ definition }] })).toThrow(
      /identity.subject.type must be non-empty/,
    );
  });

  it("rejects duplicate pack keys, invalid revisions, and credentials before transport", async () => {
    const request = vi.fn().mockResolvedValue({ ready: false });
    const client = new ClientSetupClient(request);
    const duplicate: ClientSetupManifest = {
      reportingPacks: [{ definition: reportingPack }, { definition: reportingPack }],
    };
    const invalidRevision: ClientSetupManifest = {
      reportingPacks: [{ definition: reportingPack, expectedRevision: -1 }],
    };

    expect(() => validateClientSetupManifest(duplicate)).toThrow("duplicate reporting pack");
    await expect(client.apply("acme", duplicate, { idempotencyKey: "setup-acme-1" })).rejects.toThrow(
      "duplicate reporting pack",
    );
    expect(() => validateClientSetupManifest(invalidRevision)).toThrow("non-negative integer");
    expect(() =>
      validateClientSetupManifest({
        oauthClients: [
          {
            clientId: "acme-ingest",
            purposeProfile: "ingest",
            clientSecret: "must-not-be-accepted",
          } as never,
        ],
      }),
    ).toThrow("client secrets");
    expect(request).not.toHaveBeenCalled();
  });

  it("rejects a blank apply idempotency key before transport", async () => {
    const request = vi.fn();

    await expect(
      new ClientSetupClient(request).apply(
        "acme",
        { reportingPacks: [{ definition: reportingPack }] },
        {
          idempotencyKey: " ",
        },
      ),
    ).rejects.toThrow("an idempotency key is required");
    expect(request).not.toHaveBeenCalled();
  });

  it("accepts a count pack with staff and exact-subject templates", () => {
    expect(() => validateClientSetupManifest({ reportingPacks: [{ definition: reportingPack }] })).not.toThrow();
  });

  it("accepts configured failure predicates and explicitly bound flows", () => {
    const definition: PackDefinition = {
      ...reportingPack,
      metrics: [
        {
          key: "denials",
          label: "Denials",
          kind: "count",
          calculation: "failure_count",
          match: [{ selector: "payload.state", exact: "denied" }],
        },
        { key: "journeys", label: "Journeys", kind: "count", calculation: "flow", flowResult: "completions" },
      ],
      templates: [
        { ...reportingPack.templates[0], allowedMetrics: ["journeys"], aggregation: "flow", flowRule: "journey" },
      ],
      flowRules: [
        {
          key: "journey",
          correlationSelector: "payload.journeyId",
          familySelector: "payload.family",
          stepSelector: "payload.step",
          startMarkers: ["open"],
          completionMarkers: ["done"],
          includeUncorrelated: false,
        },
      ],
    };

    expect(() => validateClientSetupManifest({ reportingPacks: [{ definition }] })).not.toThrow();
  });

  it("accepts Custd's selector-less standard environment dimension", () => {
    const environmentPack = {
      ...reportingPack,
      dimensions: [{ key: "environment", label: "Environment" }],
      templates: [
        {
          ...reportingPack.templates[0],
          allowedDimensions: ["environment"],
          allowedFilters: [{ dimension: "environment", operators: ["eq", "in"] }],
        },
      ],
    };

    expect(() =>
      validateClientSetupManifest({ reportingPacks: [{ definition: environmentPack as PackDefinition }] }),
    ).not.toThrow();
    expect(() =>
      validateClientSetupManifest({
        reportingPacks: [
          { definition: { ...environmentPack, dimensions: [{ key: "region", label: "Region" }] } as PackDefinition },
        ],
      }),
    ).toThrow("selector");
  });

  it("rejects reporting packs without required core fields or templates", () => {
    const requiredFields: Array<keyof PackDefinition> = ["owner", "version", "metrics", "templates", "trust", "proof"];

    for (const field of requiredFields) {
      const incomplete = { ...reportingPack } as Record<string, unknown>;
      delete incomplete[field];
      expect(() => validateClientSetupManifest({ reportingPacks: [{ definition: incomplete as never }] })).toThrow(
        field,
      );
    }

    const missingTemplateFields = ["name", "allowedMetrics", "sourceModes", "maxRows", "eventTypes", "aggregation"];
    for (const field of missingTemplateFields) {
      const template = { ...reportingPack.templates[0] } as Record<string, unknown>;
      delete template[field];
      const incomplete = { ...reportingPack, templates: [template] };
      expect(() => validateClientSetupManifest({ reportingPacks: [{ definition: incomplete as never }] })).toThrow(
        field,
      );
    }
  });

  it("applies once and polls readiness until the runtime activates the pack", async () => {
    const manifest: ClientSetupManifest = { reportingPacks: [{ definition: reportingPack }] };
    const applied = {
      tenantSlug: "acme",
      manifestDigest: "digest-1",
      ready: false,
      state: "attention_required",
      resources: [],
      safeNextAction: "retry",
      safeNextActionCode: "reporting_pack_activation_pending",
      observedAt: "2026-08-26T00:00:00Z",
    };
    const pending = { ...applied };
    const ready = {
      ...applied,
      ready: true,
      state: "ready",
      safeNextAction: "none",
      safeNextActionCode: "",
      operation: {
        uuid: "019d-operation-1",
        idempotencyKey: "setup-acme-1",
        state: "completed",
        createdAt: "2026-08-26T00:00:00Z",
        updatedAt: "2026-08-26T00:00:01Z",
        completedAt: "2026-08-26T00:00:01Z",
      },
    };
    const request = vi.fn().mockResolvedValueOnce(applied).mockResolvedValueOnce(pending).mockResolvedValueOnce(ready);
    const client = new ClientSetupClient(request);

    const result = await client.applyAndWait("acme", manifest, {
      idempotencyKey: "setup-acme-1",
      timeoutMs: 100,
      intervalMs: 1,
    });

    expect(result.apply).toEqual(applied);
    expect(result.readiness).toEqual(ready);
    expect(result.readiness.operation?.idempotencyKey).toBe("setup-acme-1");
    expect(result.readiness.operation?.completedAt).toBe("2026-08-26T00:00:01Z");
    expect(request).toHaveBeenCalledTimes(3);
    expect(request.mock.calls.map(([method, path]) => [method, path])).toEqual([
      ["PUT", "/admin/tenant-manifest/acme"],
      ["GET", "/admin/tenant-manifest/acme/readiness"],
      ["GET", "/admin/tenant-manifest/acme/readiness"],
    ]);
  });

  it("returns the readiness response without polling again on a fix action", async () => {
    const manifest: ClientSetupManifest = { reportingPacks: [{ definition: reportingPack }] };
    const applied = {
      tenantSlug: "acme",
      manifestDigest: "digest-1",
      ready: false,
      state: "attention_required",
      resources: [],
      safeNextAction: "retry",
      safeNextActionCode: "reporting_pack_activation_pending",
      observedAt: "2026-08-26T00:00:00Z",
    };
    const fix = {
      ...applied,
      safeNextAction: "fix",
      safeNextActionCode: "reporting_pack_revision_conflict",
    };
    const request = vi.fn().mockResolvedValueOnce(applied).mockResolvedValueOnce(fix);
    const client = new ClientSetupClient(request);

    const result = await client.applyAndWait("acme", manifest, {
      idempotencyKey: "setup-acme-1",
      timeoutMs: 100,
      intervalMs: 1,
    });

    expect(result.readiness).toEqual(fix);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("times out with the last actionable readiness code", async () => {
    const manifest: ClientSetupManifest = { reportingPacks: [{ definition: reportingPack }] };
    const pending = {
      tenantSlug: "acme",
      manifestDigest: "digest-1",
      ready: false,
      state: "attention_required",
      resources: [],
      safeNextAction: "retry",
      safeNextActionCode: "reporting_pack_activation_pending",
      observedAt: "2026-08-26T00:00:00Z",
    };
    const request = vi.fn().mockResolvedValue(pending);
    const client = new ClientSetupClient(request);

    await expect(
      client.applyAndWait("acme", manifest, { idempotencyKey: "setup-acme-1", timeoutMs: 5, intervalMs: 1 }),
    ).rejects.toThrow(
      'timed out waiting for tenant manifest readiness for "acme" after 5ms (action=retry, code=reporting_pack_activation_pending)',
    );
  });
});
