export type EventContext = {
  page?: {
    url?: string;
    path?: string;
    title?: string;
    referrer?: string;
  };
  /** Custd refuses an event without a known device type, such as `server`, `desktop` or `mobile`. */
  device: {
    type: string;
    os?: string;
    browser?: string;
  };
  locale?: string;
  timezone?: string;
  ip?: string;
  appVersion?: string;
  networkState?: "offline" | "online" | "unknown";
};

export type EventEnvelope = {
  eventUuid?: string;
  eventTypeSlug: string;
  schemaVersion: string;
  timestamp: string;
  sessionId?: string;
  anonymousId?: string;
  userUuid?: string | null;
  /**
   * Leave it out: Custd uses the credential's own company. A different company is refused.
   * The client's `actingCompanySlug` does not apply to events.
   */
  companySlug?: string;
  /**
   * The environment this event came from. One credential serves every
   * environment, so this is how a preview build, a staging deploy, or a local
   * machine declares itself without provisioning another credential. It is sent
   * as the reserved `custd.environment` label, not as a field of its own.
   */
  environment?: string;
  labels?: Record<string, string>;
  context: EventContext;
  payload: Record<string, unknown>;
};

export type PrepareEventMode = "producer" | "browser-cookieless";

export type PrepareEventOptions = {
  mode?: PrepareEventMode;
};

export function validateEvent(event: EventEnvelope): void {
  const missing: string[] = [];

  if (!event.eventUuid) missing.push("eventUuid");
  if (!event.eventTypeSlug) missing.push("eventTypeSlug");
  if (!event.schemaVersion) missing.push("schemaVersion");
  if (!event.timestamp) missing.push("timestamp");
  if (!event.sessionId) missing.push("sessionId");
  if (!event.anonymousId) missing.push("anonymousId");
  if (!event.context) missing.push("context");
  if (!event.payload) missing.push("payload");

  const deviceType = event.context?.device?.type;
  if (!deviceType) missing.push("context.device.type");

  if (missing.length > 0) {
    throw new Error(`custd: missing required fields: ${missing.join(", ")}`);
  }
  validateEnvironmentValue(event.environment ?? "");
  validateProducerLabels(event as EventEnvelope & Record<string, unknown>);
}

const labelKeyPattern = /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/;

/** Reserved envelope label carrying a declared environment. */
export const environmentLabelKey = "custd.environment";

const environmentValuePattern = /^[a-z][a-z0-9-]{0,31}$/;

/**
 * Checks a declared environment against the contract ingest applies, so a
 * rejected declaration fails locally instead of failing the event at the API.
 */
export function validateEnvironmentValue(value: string): void {
  if (value === "") return;
  if (value !== value.trim() || !environmentValuePattern.test(value)) {
    throw new Error(
      `custd: environment ${JSON.stringify(value)} must be lowercase letters, digits and hyphens, at most 32 characters`,
    );
  }
  if (value === "unclassified") {
    throw new Error('custd: environment "unclassified" is reserved');
  }
}

/**
 * Stamps the effective environment onto the envelope labels. An event-level
 * declaration wins over the client default, and a label the caller set is never
 * overwritten.
 */
export function applyEnvironmentLabel(event: EventEnvelope, clientEnvironment?: string): void {
  const effective = event.environment || clientEnvironment || "";
  if (effective === "") return;
  event.labels = { ...(event.labels ?? {}) };
  if (event.labels[environmentLabelKey] === undefined) {
    event.labels[environmentLabelKey] = effective;
  }
}

function validateProducerLabels(event: EventEnvelope & Record<string, unknown>): void {
  if ("resolvedLabels" in event || "vocabularyFingerprint" in event) {
    throw new Error("custd: server-owned label fields are not accepted");
  }
  if (event.labels === undefined) return;
  if (event.labels === null || typeof event.labels !== "object" || Array.isArray(event.labels)) {
    throw new Error("custd: labels must be an object of strings");
  }
  const entries = Object.entries(event.labels);
  if (entries.length > 16) throw new Error("custd: labels may contain at most 16 entries");
  for (const [key, value] of entries) {
    if (!labelKeyPattern.test(key) || utf8Bytes(key) > 64 || key.startsWith("custd.")) {
      throw new Error(`custd: labels.${key} has an invalid key`);
    }
    if (typeof value !== "string" || value === "" || value !== value.trim() || utf8Bytes(value) > 128) {
      throw new Error(`custd: labels.${key} has an invalid value`);
    }
  }
}

function utf8Bytes(value: string): number {
  return new TextEncoder().encode(value).length;
}

export function validateBrowserEvent(event: EventEnvelope): void {
  const missing: string[] = [];

  if (!event.eventUuid) missing.push("eventUuid");
  if (!event.eventTypeSlug) missing.push("eventTypeSlug");
  if (!event.schemaVersion) missing.push("schemaVersion");
  if (!event.timestamp) missing.push("timestamp");
  if (!event.context) missing.push("context");
  if (!event.payload) missing.push("payload");
  if (!event.payload?.siteUuid) missing.push("payload.siteUuid");

  const deviceType = event.context?.device?.type;
  if (!deviceType) missing.push("context.device.type");

  if (missing.length > 0) {
    throw new Error(`custd: missing required browser fields: ${missing.join(", ")}`);
  }
  validateEnvironmentValue(event.environment ?? "");
  validateProducerLabels(event as EventEnvelope & Record<string, unknown>);
}

export function prepareEvent(event: EventEnvelope, options: PrepareEventOptions = {}): EventEnvelope {
  if (options.mode === "browser-cookieless") {
    return {
      ...event,
      eventUuid: event.eventUuid || randomUUID(),
      sessionId: event.sessionId ?? "",
      anonymousId: event.anonymousId ?? "",
    };
  }
  return {
    ...event,
    eventUuid: event.eventUuid || randomUUID(),
    sessionId: event.sessionId || randomUUID(),
    anonymousId: event.anonymousId || randomUUID(),
  };
}

/** Opaque per-event identity, including runtimes without Web Crypto. Not an authentication token. */
export function createEventId(): string {
  return randomUUID();
}

export function randomUUID(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
    (Number(c) ^ ((Math.random() * 16) >> (Number(c) / 4))).toString(16),
  );
}
