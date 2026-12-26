import type { AppHostingBucketObjectRestoreRequest, AppHostingBucketVersionQuery, AppHostingDatabaseRestoreRequest } from "./app-hosting.js";
/** Problem codes app hosting answers with, beyond the generic ones. */
export declare const APP_HOSTING_PROBLEM_CODES: {
    /** A removal whose confirmation does not name the environment it removes; nothing was removed. */
    readonly removalNotConfirmed: "removal_not_confirmed";
    /** A first declaration past the company's environment limit. */
    readonly environmentLimitReached: "environment_limit_reached";
    /** An environment limit outside 0 to 100. */
    readonly invalidLimit: "invalid_limit";
    /** An export of an app that has no database. */
    readonly noDatabase: "no_database";
    /** Hosting's refusal of an export or download, in its words. */
    readonly databaseExportRefused: "database_export_refused";
    /** A download of an export the app does not have. */
    readonly databaseExportNotFound: "database_export_not_found";
    /** A log-history window longer than six hours. */
    readonly logHistoryRangeTooLong: "log_history_range_too_long";
    /** A log-history window older than 30 days. */
    readonly logHistoryTooOld: "log_history_too_old";
    /** Malformed start, end or limit parameters on a log-history request. */
    readonly invalidLogHistoryRange: "invalid_log_history_range";
    /** A usage range the API does not offer. */
    readonly invalidUsageRange: "invalid_usage_range";
    /** A live usage speed the API does not offer. */
    readonly invalidUsageSpeed: "invalid_usage_speed";
    /** A database restore without confirm: true. */
    readonly databaseRestoreNotConfirmed: "database_restore_not_confirmed";
    /** Hosting's refusal of a database restore, in its words. */
    readonly databaseRestoreRefused: "database_restore_refused";
    /** A read of a database restore the app does not have. */
    readonly databaseRestoreNotFound: "database_restore_not_found";
    /** The app's environment has not been created yet. */
    readonly notProvisioned: "not_provisioned";
    /** A malformed scheduled job key. */
    readonly invalidScheduleKey: "invalid_schedule_key";
    /** A malformed scheduled job run name. */
    readonly invalidScheduleRun: "invalid_schedule_run";
    /** An active conflicting run prevents queuing an immediate schedule run. */
    readonly hostingConflict: "hosting_conflict";
    /** Org-database endpoints require database.perOrganisation = true in the declaration. */
    readonly notPerOrganisationDatabase: "not_per_organisation_database";
    /** The organisation database is not yet provisioned for that operation. */
    readonly orgDatabaseNotReady: "org_database_not_ready";
    /** A destructive org-database operation requires confirm: true. */
    readonly confirmRequired: "confirm_required";
    /** The project environment has no declared bucket. */
    readonly bucketNotDeclared: "bucket_not_declared";
    /** A bucket object restore without confirm: true. */
    readonly bucketRestoreNotConfirmed: "bucket_restore_not_confirmed";
    /** A bucket object restore missing key or versionId. */
    readonly invalidBucketRestoreRequest: "invalid_bucket_restore_request";
    /** The named object or version was not found in the bucket. */
    readonly bucketObjectNotFound: "bucket_object_not_found";
    /** Malformed prefix, marker or limit parameters on a bucket version listing. */
    readonly invalidBucketVersionQuery: "invalid_bucket_version_query";
    /** Hosting's refusal of a bucket object operation, in its words. */
    readonly bucketOperationRefused: "bucket_operation_refused";
};
export type AppHostingProblemCode = (typeof APP_HOSTING_PROBLEM_CODES)[keyof typeof APP_HOSTING_PROBLEM_CODES];
/** Refuses a removal that does not name what it removes. */
export declare function assertRemovalConfirmation<T extends {
    confirm: string;
}>(query: T): T;
export declare function assertDatabaseRestore(sent: AppHostingDatabaseRestoreRequest): AppHostingDatabaseRestoreRequest;
export declare function assertBucketRestore(sent: AppHostingBucketObjectRestoreRequest): AppHostingBucketObjectRestoreRequest;
/** Refuses a negative limit. A limit of 0 asks for the server's own. */
export declare function assertBucketVersionLimit(query: AppHostingBucketVersionQuery): AppHostingBucketVersionQuery;
export declare function assertOrganisationUuid<T extends {
    organisationUuid: string;
}>(sent: T): T;
