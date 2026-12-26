import type { AppRealtimeGrant, AppRealtimeGrantRequest, AppRealtimePublishBatch, AppRealtimePublishResult, AppRealtimeStatus } from "./admin-app-realtime.js";
import type { AdminAuditNamespace } from "./admin-audit.js";
import type { AppAuditEventBatch, AppPrincipalAuthorityDecision, AppPrincipalAuthorityRequest, AppProcessingConfig, AppProcessingCreateJobRequest, AppProcessingJob, AppProcessingJobList, AppProcessingListJobsOptions, AppProcessingMergeCandidatesRequest, AppProcessingStatus, AppProcessingUsage, AppProcessingUsageQuery, AppUsageBatch, AppWriteResult, ListEnvironmentOrgAuditEventsQuery, OrgAuditListResponse, UpdateAppProcessingConfigRequest } from "./admin-auth-project-calls.js";
import type { AuthProjectAdminClient } from "./admin-auth-projects.js";
import type { UsageAdminClient, UsageQuery, UsageReport } from "./admin-usage.js";
import type { AppFilesClient } from "./app-files.js";
import type { AppNotificationsClient } from "./app-notifications.js";
import { AppApiKeysClient, AppEntitlementsClient, AppFeatureFlagsClient, AppImportsClient, AppInboxClient, AppJobsClient, AppPdfClient, AppSearchClient, AppTeamsClient, AppWebhooksClient } from "./app-steps-2-to-6.js";
import { ApplicationTokenVerifier, type ApplicationTokenVerifierConfig } from "./application-token-verifier.js";
import type { ApiRequester, RequestOptions } from "./request.js";
/** Online authority check request for one application access token. Never log this value. */
export type ApplicationAuthorityRequest = {
    accessToken: string;
};
/** Online authority decision, including HTTP-200 denials. */
export type ApplicationAuthorityDecision = {
    authorized: boolean;
    reason: string;
};
export type AppEnvironmentConfig = {
    environmentId?: string;
    issuer?: string;
    applicationAudience?: string;
    applicationNativeAudience?: string;
    errorWriteKey?: string;
};
export type AppClientDeps = {
    config: AppEnvironmentConfig;
    files: AppFilesClient;
    notifications: AppNotificationsClient;
    authProjects: AuthProjectAdminClient;
    audit: AdminAuditNamespace;
    usage: UsageAdminClient;
    request: ApiRequester;
    fetch: typeof fetch;
    checkApplicationAuthority: (request: ApplicationAuthorityRequest, options?: RequestOptions) => Promise<ApplicationAuthorityDecision>;
};
export declare class AppRealtimeClient {
    private readonly authProjects;
    constructor(authProjects: AuthProjectAdminClient);
    publishChanges(environmentId: string, batch: AppRealtimePublishBatch, options?: RequestOptions): Promise<AppRealtimePublishResult>;
    createGrant(environmentId: string, request: AppRealtimeGrantRequest, options?: RequestOptions): Promise<AppRealtimeGrant>;
    getStatus(environmentId: string, options?: RequestOptions): Promise<AppRealtimeStatus>;
}
export declare class AppProcessingClient {
    private readonly authProjects;
    constructor(authProjects: AuthProjectAdminClient);
    createJob(environmentId: string, body: AppProcessingCreateJobRequest, options?: RequestOptions): Promise<AppProcessingJob>;
    listJobs(environmentId: string, organisationId?: string, options?: AppProcessingListJobsOptions): Promise<AppProcessingJobList>;
    getJob(environmentId: string, jobId: string, organisationId?: string, options?: RequestOptions): Promise<AppProcessingJob>;
    getStatus(environmentId: string, options?: RequestOptions): Promise<AppProcessingStatus>;
    mergeCandidates(environmentId: string, body: AppProcessingMergeCandidatesRequest, options?: RequestOptions): Promise<AppProcessingJob>;
    getConfig(environmentId: string, options?: RequestOptions): Promise<AppProcessingConfig>;
    updateConfig(environmentId: string, body: UpdateAppProcessingConfigRequest, options?: RequestOptions): Promise<AppProcessingConfig>;
    getUsage(environmentId: string, query?: AppProcessingUsageQuery, options?: RequestOptions): Promise<AppProcessingUsage>;
}
export declare class AppAuditClient {
    private readonly environmentId;
    private readonly authProjects;
    private readonly audit;
    constructor(environmentId: string, authProjects: AuthProjectAdminClient, audit: AdminAuditNamespace);
    recordEvents(slug: string, batch: AppAuditEventBatch, options?: RequestOptions): Promise<AppWriteResult>;
    recordEnvironmentEvents(batch: AppAuditEventBatch, options?: RequestOptions): Promise<AppWriteResult>;
    recordEventsForEnvironment(environmentId: string, batch: AppAuditEventBatch, options?: RequestOptions): Promise<AppWriteResult>;
    listEvents(...args: Parameters<AdminAuditNamespace["listEvents"]>): ReturnType<AdminAuditNamespace["listEvents"]>;
    getEvent(...args: Parameters<AdminAuditNamespace["getEvent"]>): ReturnType<AdminAuditNamespace["getEvent"]>;
    listOrgEvents(organisationId: string, query?: ListEnvironmentOrgAuditEventsQuery, options?: RequestOptions): Promise<OrgAuditListResponse>;
}
export declare class AppUsageClient {
    private readonly environmentId;
    private readonly authProjects;
    private readonly usage;
    constructor(environmentId: string, authProjects: AuthProjectAdminClient, usage: UsageAdminClient);
    record(slug: string, batch: AppUsageBatch, options?: RequestOptions): Promise<AppWriteResult>;
    recordEnvironment(batch: AppUsageBatch, options?: RequestOptions): Promise<AppWriteResult>;
    recordForEnvironment(environmentId: string, batch: AppUsageBatch, options?: RequestOptions): Promise<AppWriteResult>;
    get(query?: UsageQuery, options?: RequestOptions): Promise<UsageReport>;
}
export declare class AppAuthorityClient {
    private readonly environmentId;
    private readonly authProjects;
    private readonly checkTokenFn;
    constructor(environmentId: string, authProjects: AuthProjectAdminClient, checkTokenFn: (request: ApplicationAuthorityRequest, options?: RequestOptions) => Promise<ApplicationAuthorityDecision>);
    checkToken(request: ApplicationAuthorityRequest, options?: RequestOptions): Promise<ApplicationAuthorityDecision>;
    checkPrincipal(slug: string, body: AppPrincipalAuthorityRequest, options?: RequestOptions): Promise<AppPrincipalAuthorityDecision>;
    checkEnvironmentPrincipal(body: AppPrincipalAuthorityRequest, options?: RequestOptions): Promise<AppPrincipalAuthorityDecision>;
    checkPrincipalForEnvironment(environmentId: string, body: AppPrincipalAuthorityRequest, options?: RequestOptions): Promise<AppPrincipalAuthorityDecision>;
}
/** Server-side application facade exposed at `client.app`. */
export declare class AppClient {
    readonly environmentId: string;
    readonly issuer?: string;
    readonly applicationAudience?: string;
    readonly applicationNativeAudience?: string;
    readonly errorWriteKey?: string;
    readonly files: AppFilesClient;
    readonly notifications: AppNotificationsClient;
    readonly realtime: AppRealtimeClient;
    readonly processing: AppProcessingClient;
    readonly audit: AppAuditClient;
    readonly usage: AppUsageClient;
    readonly authority: AppAuthorityClient;
    readonly teams: AppTeamsClient;
    readonly apiKeys: AppApiKeysClient;
    readonly entitlements: AppEntitlementsClient;
    readonly featureFlags: AppFeatureFlagsClient;
    readonly inbox: AppInboxClient;
    readonly webhooks: AppWebhooksClient;
    readonly jobs: AppJobsClient;
    readonly search: AppSearchClient;
    readonly imports: AppImportsClient;
    readonly pdf: AppPdfClient;
    private readonly fetchImpl;
    constructor(deps: AppClientDeps);
    /**
     * Builds an `ApplicationTokenVerifier` using `CUSTD_ISSUER`, `CUSTD_APPLICATION_AUDIENCE`,
     * and `CUSTD_ENVIRONMENT_ID` configured on the client.
     */
    verifier(overrides?: Partial<ApplicationTokenVerifierConfig>): ApplicationTokenVerifier;
    /** Builds an `ApplicationTokenVerifier` for `CUSTD_APPLICATION_NATIVE_AUDIENCE`. */
    nativeVerifier(overrides?: Partial<ApplicationTokenVerifierConfig>): ApplicationTokenVerifier;
    private buildVerifier;
}
