// An app's own running server sends Custd its audit events and usage with an
// app server credential. The app keeps its records; Custd keeps only names,
// ids, outcomes and quantities, which the tenant reads through the audit
// events read and the usage report.

import type { EnvironmentServerCredential, EnvironmentServerCredentialList } from "./admin-auth-projects.js";

/** App audit outcomes. An app records what finished. */
export const APP_AUDIT_OUTCOMES = {
  success: "success",
  failure: "failure",
  denied: "denied",
} as const;

export type AppAuditOutcome = (typeof APP_AUDIT_OUTCOMES)[keyof typeof APP_AUDIT_OUTCOMES];

/** Problem codes the app write routes answer with (409). */
export const APP_WRITE_PROBLEM_CODES = {
  /** A usage batch that would register a meter past the app's 32; nothing in it is stored. */
  usageMeterLimit: "app_usage_meter_limit",
  /** A server credential past the app's limit. */
  serverCredentialLimit: "app_server_credential_limit",
  /** A replayed audit event id with other content; the batch is rolled back. */
  auditReplayChanged: "app_audit_replay_changed",
} as const;

export type AppWriteProblemCode = (typeof APP_WRITE_PROBLEM_CODES)[keyof typeof APP_WRITE_PROBLEM_CODES];

/**
 * A credential the app's own server uses to reach the chosen Custd services. The secret is in this
 * response only.
 */
export type AppServerCredential = EnvironmentServerCredential;

/** The metadata of an app's active server credentials. */
export type AppServerCredentialList = EnvironmentServerCredentialList;

/** One live app server credential whose scopes are empty or could not be read, and why. */
export type AppServerCredentialScopeProblem = {
  companySlug: string;
  clientId: string;
  projectId: string;
  environmentId: string;
  appSlug: string;
  scopes: string[];
  issue: string;
};

/** The platform-wide audit of app server credential scopes. */
export type AppServerCredentialScopeAudit = {
  totalChecked: number;
  problemCount: number;
  problems: AppServerCredentialScopeProblem[];
};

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

/** App principal authority reasons. `authorized` is the only one that admits. */
export const APP_PRINCIPAL_AUTHORITY_REASONS = {
  authorized: "authorized",
  notMember: "not_member",
  suspended: "suspended",
  appAccessRevoked: "app_access_revoked",
  unknownPrincipal: "unknown_principal",
} as const;

export type AppPrincipalAuthorityReason =
  (typeof APP_PRINCIPAL_AUTHORITY_REASONS)[keyof typeof APP_PRINCIPAL_AUTHORITY_REASONS];

/** A principal the app stored, such as a connector grant's owner. It carries no token of theirs. */
export type AppPrincipalAuthorityRequest = { organisationId: string; principalId: string };

/** Custd's current answer. A refusal has `authorized` false and one reason. */
export type AppPrincipalAuthorityDecision = { authorized: boolean; reason: AppPrincipalAuthorityReason };
