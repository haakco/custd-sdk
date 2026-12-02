// An app's own running server sends Custd its audit events and usage with an
// app server credential. The app keeps its records; Custd keeps only names,
// ids, outcomes and quantities, which the tenant reads through the audit
// events read and the usage report.

import type { AppDeployCredential, AppDeployCredentialSummary } from "./admin-apps.js";

/** App audit outcomes. An app records what finished. */
export const APP_AUDIT_OUTCOMES = {
  success: "success",
  failure: "failure",
  denied: "denied",
} as const;

export type AppAuditOutcome = (typeof APP_AUDIT_OUTCOMES)[keyof typeof APP_AUDIT_OUTCOMES];

/**
 * A credential the app's own server uses to record its audit events and usage. The secret is in
 * this response only.
 */
export type AppServerCredential = AppDeployCredential;

/** The metadata of an app's active server credentials. */
export type AppServerCredentialList = { credentials: AppDeployCredentialSummary[] };

/**
 * One finished action the app records. `eventId` is the app's own UUID for it; sending it again
 * is a duplicate. `action` and `resourceType` are lowercase dot-separated names, stored as
 * app.<name>. `resourceId` is an id, never content or personal data.
 */
export type AppAuditEvent = {
  eventId: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  outcome: AppAuditOutcome;
  /** ISO 8601 timestamp. */
  occurredAt: string;
};

/** 1 to 100 audit events. */
export type AppAuditEventBatch = { events: AppAuditEvent[] };

/**
 * One usage quantity the app measured. `sequence` is the app's own increasing id for it, such as
 * its outbox row id; sending it again with the same values is a duplicate. The meter is shown as
 * app.<slug>.<meter> and keeps the unit of its first fact.
 */
export type AppUsageFact = {
  sequence: number;
  meter: string;
  unit: string;
  quantity: number;
  /** ISO 8601 timestamp. */
  occurredAt: string;
};

/** 1 to 200 usage facts. */
export type AppUsageBatch = { facts: AppUsageFact[] };

/** What one write recorded and what Custd already had. */
export type AppWriteResult = { recorded: number; duplicates: number };
