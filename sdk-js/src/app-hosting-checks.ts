import type {
  AppHostingBucketObjectRestoreRequest,
  AppHostingBucketVersionQuery,
  AppHostingDatabaseRestoreRequest,
} from "./app-hosting.js";

/** Problem codes app hosting answers with, beyond the generic ones. */
export const APP_HOSTING_PROBLEM_CODES = {
  /** A removal whose confirmation does not name the environment it removes; nothing was removed. */
  removalNotConfirmed: "removal_not_confirmed",
  /** A first declaration past the company's environment limit. */
  environmentLimitReached: "environment_limit_reached",
  /** An environment limit outside 0 to 100. */
  invalidLimit: "invalid_limit",
  /** An export of an app that has no database. */
  noDatabase: "no_database",
  /** Hosting's refusal of an export or download, in its words. */
  databaseExportRefused: "database_export_refused",
  /** A download of an export the app does not have. */
  databaseExportNotFound: "database_export_not_found",
  /** A log-history window longer than six hours. */
  logHistoryRangeTooLong: "log_history_range_too_long",
  /** A log-history window older than 30 days. */
  logHistoryTooOld: "log_history_too_old",
  /** Malformed start, end or limit parameters on a log-history request. */
  invalidLogHistoryRange: "invalid_log_history_range",
  /** A usage range the API does not offer. */
  invalidUsageRange: "invalid_usage_range",
  /** A live usage speed the API does not offer. */
  invalidUsageSpeed: "invalid_usage_speed",
  /** A database restore without confirm: true. */
  databaseRestoreNotConfirmed: "database_restore_not_confirmed",
  /** Hosting's refusal of a database restore, in its words. */
  databaseRestoreRefused: "database_restore_refused",
  /** A read of a database restore the app does not have. */
  databaseRestoreNotFound: "database_restore_not_found",
  /** The app's environment has not been created yet. */
  notProvisioned: "not_provisioned",
  /** A malformed scheduled job key. */
  invalidScheduleKey: "invalid_schedule_key",
  /** A malformed scheduled job run name. */
  invalidScheduleRun: "invalid_schedule_run",
  /** An active conflicting run prevents queuing an immediate schedule run. */
  hostingConflict: "hosting_conflict",
  /** Org-database endpoints require database.perOrganisation = true in the declaration. */
  notPerOrganisationDatabase: "not_per_organisation_database",
  /** The organisation database is not yet provisioned for that operation. */
  orgDatabaseNotReady: "org_database_not_ready",
  /** A destructive org-database operation requires confirm: true. */
  confirmRequired: "confirm_required",
  /** The project environment has no declared bucket. */
  bucketNotDeclared: "bucket_not_declared",
  /** A bucket object restore without confirm: true. */
  bucketRestoreNotConfirmed: "bucket_restore_not_confirmed",
  /** A bucket object restore missing key or versionId. */
  invalidBucketRestoreRequest: "invalid_bucket_restore_request",
  /** The named object or version was not found in the bucket. */
  bucketObjectNotFound: "bucket_object_not_found",
  /** Malformed prefix, marker or limit parameters on a bucket version listing. */
  invalidBucketVersionQuery: "invalid_bucket_version_query",
  /** Hosting's refusal of a bucket object operation, in its words. */
  bucketOperationRefused: "bucket_operation_refused",
} as const;

export type AppHostingProblemCode = (typeof APP_HOSTING_PROBLEM_CODES)[keyof typeof APP_HOSTING_PROBLEM_CODES];

/** Refuses a removal that does not name what it removes. */
export function assertRemovalConfirmation<T extends { confirm: string }>(query: T): T {
  const confirm = query.confirm.trim();
  if (!confirm) throw new Error("custd: app hosting removal needs the project environment UUID as its confirmation");
  return { ...query, confirm };
}

export function assertDatabaseRestore(sent: AppHostingDatabaseRestoreRequest): AppHostingDatabaseRestoreRequest {
  const exportId = sent.exportId.trim();
  if (!exportId) throw new Error("custd: app hosting database restore needs an export id");
  return { ...sent, exportId };
}

export function assertBucketRestore(sent: AppHostingBucketObjectRestoreRequest): AppHostingBucketObjectRestoreRequest {
  const key = sent.key.trim();
  if (!key) throw new Error("custd: app hosting bucket object restore needs a key");
  const versionId = sent.versionId.trim();
  if (!versionId) throw new Error("custd: app hosting bucket object restore needs a version id");
  return { ...sent, key, versionId };
}

/** Refuses a negative limit. A limit of 0 asks for the server's own. */
export function assertBucketVersionLimit(query: AppHostingBucketVersionQuery): AppHostingBucketVersionQuery {
  if (query.limit !== undefined && query.limit < 0) {
    throw new Error("custd: app hosting bucket version limit must be positive");
  }
  return { ...query, limit: query.limit || undefined };
}

export function assertOrganisationUuid<T extends { organisationUuid: string }>(sent: T): T {
  const organisationUuid = sent.organisationUuid.trim();
  if (!organisationUuid) throw new Error("custd: org database needs an organisation uuid");
  return { ...sent, organisationUuid };
}
