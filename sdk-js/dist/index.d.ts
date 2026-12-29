import { AccountHelpClient } from "./account-help.js";
import { AccountingClient } from "./accounting.js";
import { AccountingEvidenceAdminClient } from "./admin-accounting-evidence.js";
import { type AdminAuditExportResponse, AdminAuditNamespace } from "./admin-audit.js";
import { AuthProjectAdminClient } from "./admin-auth-projects.js";
import { CampaignEmailAdminClient } from "./admin-campaign-email.js";
import { ClientSetupClient } from "./admin-client-setup.js";
import { CompanyDomainAdminClient } from "./admin-company-domains.js";
import { CompanyRoleAdminClient } from "./admin-company-roles.js";
import { DataLabelAdminClient } from "./admin-data-labels.js";
import { DataScopeAdminClient } from "./admin-data-scopes.js";
import { DomainReleaseAdminClient } from "./admin-domain-releases.js";
import { EmailRelayAdminClient } from "./admin-email-relay.js";
import { EnvironmentPolicyAdminClient } from "./admin-environment-policy.js";
import { ErrorIssueAdminClient } from "./admin-error-issue-calls.js";
import { EventTypeAdminClient } from "./admin-event-types.js";
import { ImpersonationAdminClient } from "./admin-impersonation.js";
import { IngestClaimAdminClient } from "./admin-ingest-claims.js";
import { MachineAccessAdminClient } from "./admin-machine-access.js";
import { ManagedAuditAdminClient } from "./admin-managed-audit.js";
import { McpApprovalAdminClient } from "./admin-mcp-approvals.js";
import { AdminMeasurementNamespace } from "./admin-measurement-projects.js";
import { NotificationDestinationAdminClient } from "./admin-notification-destinations.js";
import { NotificationWebhookAdminClient } from "./admin-notification-webhooks.js";
import { OAuthClientAdmissionAdminClient } from "./admin-oauth-client-admissions.js";
import { AdminOAuthClientNamespace } from "./admin-oauth-clients.js";
import { OffboardingClient, type OffboardingDownloadStream } from "./admin-offboarding.js";
import { PredictionAdminClient } from "./admin-predictions.js";
import { AdminPrivacyNamespace } from "./admin-privacy.js";
import { PrivacyErasureClient } from "./admin-privacy-erasures.js";
import { ProtectedDomainAdminClient } from "./admin-protected-domains.js";
import { AdminReportingPacksNamespace } from "./admin-reporting-packs.js";
import { RetentionClient } from "./admin-retention.js";
import { RlsAdminClient } from "./admin-rls.js";
import { AdminSchemaNamespace } from "./admin-schemas.js";
import { SdkUsageAdminClient } from "./admin-sdk-usage.js";
import type { SiteAIOwnerHandoff } from "./admin-site-domain-calls.js";
import { SiteDomainAdminClient } from "./admin-site-domains.js";
import { SiteInsightsAdminClient } from "./admin-site-insights-tasks.js";
import { AdminSiteNamespace } from "./admin-sites.js";
import { AdminStorageAlertsNamespace } from "./admin-storage-alerts.js";
import { SubjectExportClient, type SubjectExportDownloadStream } from "./admin-subject-exports.js";
import { SuperuserAdminClient } from "./admin-superusers.js";
import { SystemAdminClient } from "./admin-system.js";
import { TenantStorageClient } from "./admin-tenant-storage.js";
import { AdminTenantNamespace } from "./admin-tenants.js";
import { TimePlanAdminClient } from "./admin-timeplans.js";
import { UncertaintyModelAdminClient } from "./admin-uncertainty-models.js";
import { UsageAdminClient } from "./admin-usage.js";
import { AdminUserAdminClient } from "./admin-users.js";
import { WorkflowTimingAdminClient } from "./admin-workflow-timings.js";
import { AnalyticsEventClient } from "./analytics-events.js";
import { AppClient, type ApplicationAuthorityDecision, type ApplicationAuthorityRequest } from "./app-client.js";
import { AppFilesClient } from "./app-files.js";
import { AppHostingClient } from "./app-hosting.js";
import { AppNotificationsClient } from "./app-notifications.js";
import { BackendLifecycleClient } from "./backend-lifecycle.js";
import { type HttpEndpointTimingInput } from "./http-endpoint-timing.js";
import { IngestOperationsClient } from "./ingest-operations.js";
import type { EventResult, IngestProblem, RawIngestResult } from "./ingest-types.js";
import { MeasurementClient } from "./measurement.js";
import { ParserClient } from "./parsers.js";
import { ProjectSecretsClient } from "./project-secrets.js";
import { ProtectedDomainSyncClient } from "./protected-domain-sync.js";
import { ProvisioningDataSpaceNamespace } from "./provisioning-data-spaces.js";
import { ProvisioningProducerNamespace } from "./provisioning-producers.js";
import { ProvisioningReservationsNamespace } from "./provisioning-reservations.js";
import { PublicReadClient } from "./public-reads.js";
import { ReportingNamespace } from "./reporting.js";
import type { ApiRequester, ApiResponder, RequestOptions } from "./request.js";
import { SchemaCalls } from "./schema-calls.js";
import type { ProvisionedProducerCredentials } from "./shared-types.js";
import { type SiteAIOwnerSession } from "./site-ai-owner.js";
import { StorefrontClient } from "./storefront.js";
import { SupportClient } from "./support.js";
export { PROCESSING_MERGE_STRATEGIES, type ProcessingMergeResult, type ProcessingMergeStats, type ProcessingMergeStrategy, threeWayMerge, } from "./admin-app-processing.js";
export { APP_REALTIME_PUBLISH_DEFAULT_TIMEOUT_MS, APP_REALTIME_STATES, type AppRealtimeChange, type AppRealtimeGrant, type AppRealtimeGrantRequest, type AppRealtimeLimits, type AppRealtimePublishBatch, type AppRealtimePublishResult, type AppRealtimeState, type AppRealtimeStatus, type AppRealtimeWindowCounts, } from "./admin-app-realtime.js";
export { APP_WRITE_PROBLEM_CODES, type AppWriteProblemCode } from "./admin-app-writes.js";
export { APP_ERROR_CODES } from "./admin-apps.js";
export { type ApplicationIdentityTraitValue, AuthProjectAdminClient, AuthProjectRealmNotConvergedError, AuthProjectRealmProvisionError, type AuthProjectRealmProvisionReceipt, type AuthProjectRealmProvisionRequest, type AuthProjectRealmStep, type ProcessingCsvExportRequest, type ProcessingCsvExportResult, parsePrincipalImportCsv, } from "./admin-auth-projects.js";
export { CampaignContactCSVImportError } from "./admin-campaign-email.js";
export { type ClientSetupApplyAndWaitOptions, type ClientSetupApplyAndWaitResult, type ClientSetupApplyOptions, ClientSetupClient, } from "./admin-client-setup.js";
export { validDataScopeCode, validDataScopeName } from "./admin-data-scopes-checks.js";
export { OffboardingClient, type OffboardingDownloadResponse, type OffboardingDownloadStream, } from "./admin-offboarding.js";
export { PrivacyErasureClient, PrivacyErasureError, type PrivacyErasureRetryClassification, type PrivacyErasureWaitOptions, } from "./admin-privacy-erasures.js";
export { SITE_ANALYTICS_CONNECTION_NOT_FOUND_CODE, SITE_ANALYTICS_PROPERTY_INVALID_CODE, SITE_ANALYTICS_PROVIDER_GA4, } from "./admin-site-analytics.js";
export { SITE_AUDIT_PAGES_DEFAULT_LIMIT, SITE_AUDIT_PAGES_MAX_LIMIT, SITE_LIGHTHOUSE_MAX_EXTRA_PAGES, SITE_LIGHTHOUSE_PAGE_NOT_EXTRA_CODE, } from "./admin-site-audit-pages.js";
export { SITE_CAMPAIGN_LINK_LIMIT_CODE, SITE_CAMPAIGN_LINK_TAKEN_CODE, SITE_CAMPAIGN_LINKS_MAX, } from "./admin-site-campaign-links.js";
export { SITE_DOMAIN_NOT_VERIFIED_CODE, SITE_SEARCH_CONNECTION_NOT_FOUND_CODE, SITE_SEARCH_NOT_CONFIGURED_CODE, SITE_SEARCH_RETRY_NOT_FAILING_CODE, SiteDomainAdminClient, } from "./admin-site-domains.js";
export { SITE_INSIGHTS_EXPORT_SCHEMA, SITE_INSIGHTS_EXPORT_SEARCH_METRICS_MAX_LIMIT, } from "./admin-site-export.js";
export { SITE_CHOICE_REQUIRED_CODE, SITE_INDEXNOW_DOMAIN_UNVERIFIED_CODE, SITE_INDEXNOW_KEY_UNVERIFIED_CODE, SITE_INDEXNOW_LIMIT_CODE, SITE_INDEXNOW_NOT_ENABLED_CODE, SITE_INDEXNOW_URLS_INVALID_CODE, SITE_PAGE_NOT_ON_DOMAIN_CODE, SITE_PAGE_NOT_READ_CODE, SITE_PAGE_RECHECK_LIMIT_CODE, SITE_PAGE_RECHECK_READ_LIMIT, SITE_SEARCH_INSPECTION_LIMIT_CODE, SITE_SEARCH_INSPECTION_NOT_CONNECTED_CODE, SITE_SEARCH_INSPECTION_URL_INVALID_CODE, } from "./admin-site-insights.js";
export { SiteInsightsTaskName } from "./admin-site-insights-tasks-constants.js";
export { SITE_NEXT_ACTIONS_MAX, SiteNextActionKind, SiteNextActionPlace, SiteNotChecked, } from "./admin-site-next-actions.js";
export { SITE_RANKINGS_DAYS_INVALID_CODE, SITE_RANKINGS_DEFAULT_DAYS, SITE_RANKINGS_MAX_DAYS, SITE_TRACKED_KEYWORD_ALL, SITE_TRACKED_KEYWORD_DEFAULT_NOTIFY_POSITION, SITE_TRACKED_KEYWORD_DUPLICATE_CODE, SITE_TRACKED_KEYWORD_INVALID_CODE, SITE_TRACKED_KEYWORD_LIMIT_CODE, SITE_TRACKED_KEYWORD_NOT_FOUND_CODE, SITE_TRACKED_KEYWORDS_MAX, SiteRankDevice, } from "./admin-site-rankings.js";
export { SAVED_SITE_REPORT_LIMIT_CODE, SAVED_SITE_REPORT_NAME_TAKEN_CODE, SITE_SAVED_REPORTS_MAX, } from "./admin-site-saved-reports.js";
export { SEARCH_POOL_MIN_CONTRIBUTORS, SEARCH_POOL_MIN_IMPRESSIONS, SEARCH_POOL_QUERIES_DEFAULT_LIMIT, SEARCH_POOL_QUERIES_MAX_LIMIT, SEARCH_POOL_SEARCH_MAX_LENGTH, SEARCH_POOL_TERMS_VERSION, SEARCH_POOL_WINDOW_DAYS, SITE_SEARCH_POOL_NOT_JOINED_CODE, SITE_SEARCH_POOL_QUERY_INVALID_CODE, SITE_SEARCH_POOL_SETTING_INVALID_CODE, SITE_SEARCH_POOL_SITE_BOUND_CODE, } from "./admin-site-search-pool.js";
export { SITE_FINDING_IMPACT_DEFAULT_DAYS, SITE_FINDING_IMPACT_MAX_DAYS, SITE_FINDING_IMPACT_MIN_DAYS, SITE_SEARCH_VALUE_DEFAULT_DAYS, SITE_SEARCH_VALUE_MAX_DAYS, SITE_SEARCH_VALUE_MAX_GOALS, SITE_SEARCH_VALUE_MAX_PAGES, } from "./admin-site-search-value.js";
export { siteStatusPagePublicUrl } from "./admin-site-status-page.js";
export { ACCESS_LOG_HOUR_INVALID_CODE, TRAFFIC_OTHER_KEY, } from "./admin-site-traffic.js";
export { SITE_KEYWORD_DEMAND_SOURCE_BING, SITE_KEYWORD_LIST_LIMIT_CODE, SITE_KEYWORD_LIST_NOT_FOUND_CODE, SiteWebPageSource, } from "./admin-site-web-data.js";
export { SubjectExportClient, type SubjectExportDownload, type SubjectExportDownloadStream, } from "./admin-subject-exports.js";
export { validateTimePlanDefinition } from "./admin-timeplans-checks.js";
export { USAGE_DEFAULT_LIMIT, USAGE_MAX_LIMIT } from "./admin-usage-checks.js";
export { ADMIN_USER_ROLES, type AdminUserRole } from "./admin-users-constants.js";
export { ANALYTICS_MAX_LABEL_FILTERS, ANALYTICS_MAX_RANGE_DAYS, ANALYTICS_RANGE_GROUP_BY, } from "./analytics-events-checks.js";
export { AppAuditClient, AppAuthorityClient, AppClient, type AppClientDeps, type AppEnvironmentConfig, type ApplicationAuthorityDecision, type ApplicationAuthorityRequest, AppProcessingClient, AppRealtimeClient, AppUsageClient, } from "./app-client.js";
export { type AppFileReplaceContentOptions, AppFilesClient, type AppFileUploadOptions, type BulkImportFileFailure, type BulkImportFileItem, type BulkImportFilesOptions, type BulkImportFilesProgress, type BulkImportFilesResult, DEFAULT_BULK_IMPORT_CONCURRENCY, type DownloadFileByGrantQuery, } from "./app-files.js";
export { APP_CHANNEL_WATCH_MODES, APP_LIVE_DEFAULT_INTERVAL_MS, APP_LIVE_PUSHED_INTERVAL_MS, type AppChannelChangeEvent, type AppChannelChangeReason, type AppChannelWatchHandle, type AppChannelWatchMode, type AppChannelWatchState, type WatchChannelOptions, watchChannel, } from "./app-live.js";
export { APP_REALTIME_PATH, type AppChannelPushEvents, type AppChannelPushTarget, AppPushChannel, type AppWebSocket, type AppWebSocketFactory, appRealtimeUrl, globalWebSocketFactory, } from "./app-push.js";
export { AppApiKeysClient, AppEntitlementsClient, AppFeatureFlagsClient, AppImportsClient, AppInboxClient, AppJobsClient, AppPdfClient, AppSearchClient, AppTeamsClient, AppWebhooksClient, DURABLE_JOB_PROBLEM_CODES, type DurableJobProblemCode, } from "./app-steps-2-to-6.js";
export { APP_USER_GATEWAY_PREFIX, AppUserGateway, type AppUserGatewayConfig, type AppUserGatewayErrorCode, type AppUserGatewayImports, type AppUserGatewayRequest, type AppUserGatewayResponse, type AppUserImportedRow, type AppUserImportField, } from "./app-user-gateway.js";
export { APPLICATION_IDENTITY_SCOPES, type ApplicationIdentityAddressClaim, type ApplicationIdentityClaims, parseApplicationIdentityClaims, readApplicationIdentityClaims, } from "./application-identity-claims.js";
export { APPLICATION_TOKEN_ERROR_CODES, type ApplicationPrincipal, ApplicationTokenKeysUnavailableError, type ApplicationTokenMiddleware, type ApplicationTokenMiddlewareNext, type ApplicationTokenMiddlewareRequest, type ApplicationTokenMiddlewareResponse, ApplicationTokenRefusedError, ApplicationTokenVerifier, type ApplicationTokenVerifierConfig, applicationAudienceGroup, hasAllPermissions, hasAnyPermission, hasPermission, } from "./application-token-verifier.js";
export { BackendLifecycleClient, type BackendLifecycleDownloader, type CompleteOffboardingOptions, type CompleteOffboardingResult, createVerifiedOffboardingExportReceiver, type OneTimeCredentialSecret, type PersistOffboardingExport, type PersistOneTimeCredentialSecret, type ReceiveAndVerifyOffboardingExport, type RotateCredentialOptions, type RotateCredentialResult, type VerifiedExportReceiverOptions, type VerifyZeroState, type ZeroStateReconciliationOptions, type ZeroStateReconciliationResult, } from "./backend-lifecycle.js";
export { BrowserSignIn, type BrowserSignInConfig, type BrowserSignInEndpoints, type CustdDiscoveryDocument, type CustdDiscoverySignIn, createSignInCodeChallenge, DEFAULT_SIGN_IN_SCOPES, SIGN_IN_ERROR_CODES, SIGN_IN_STATUSES, type SignInCompletion, type SignInDiscoveryOptions, SignInError, type SignInErrorCode, type SignInRestoreResult, type SignInSession, type SignInStart, type SignInStartOptions, type SignInState, type SignInStatus, type SignInStorage, type SignOutOptions, type SignOutResult, signInConfigFromDiscovery, } from "./browser-sign-in.js";
export { CUSTD_JOB_SIGNATURE_HEADER, CUSTD_JOB_SIGNATURE_PREVIOUS_HEADER, CUSTD_NOTIFICATION_SIGNATURE_HEADER, CUSTD_NOTIFICATION_TIMESTAMP_HEADER, CUSTD_WEBHOOK_SIGNATURE_HEADER, type CustdNotificationSignatureInput, type CustdSignatureInput, verifyCustdNotificationSignature, verifyCustdSignature, } from "./custd-signature.js";
export type { CustdDownloadStream } from "./download-stream.js";
export { type CreateEndpointTimingMiddlewareOptions, createEndpointTimingMiddleware, createHttpEndpointTimingEvent, type EndpointTimingMiddlewareRequest, type EndpointTimingMiddlewareResponse, type EndpointTimingTrackClient, HTTP_ENDPOINT_TIMING_EVENT_TYPE_SLUG, HTTP_ENDPOINT_TIMING_MAX_OCCURRED_AT_LENGTH, HTTP_ENDPOINT_TIMING_MAX_ROUTE_LENGTH, HTTP_ENDPOINT_TIMING_MAX_SERVICE_LENGTH, HTTP_ENDPOINT_TIMING_METHODS, HTTP_ENDPOINT_TIMING_SCHEMA_VERSION, HTTP_ENDPOINT_TIMING_STATUS_CLASSES, type HttpEndpointTimingInput, type HttpEndpointTimingMethod, type HttpEndpointTimingPayload, type HttpEndpointTimingStatusClass, sanitizeEndpointTimingRoute, statusClassFromHttpStatus, } from "./http-endpoint-timing.js";
export { DEFAULT_HOSTING_DATABASE_CREDENTIALS_DIR, DEFAULT_ORG_DB_IDLE_TTL_MS, DEFAULT_ORG_DB_REFRESH_INTERVAL_MS, defaultOrgDBRouterConfig, ENV_HOSTING_DATABASE_CREDENTIALS_DIR, formatOrgDatabaseCredential, ORG_DATABASE_SCHEMA_VERSION, type OrgDatabaseCredential, OrgDatabaseInvalidKeyError, type OrgDatabaseMeta, OrgDatabaseRouterClosedError, OrgDatabaseUnavailableError, OrgDBRouter, type OrgDBRouterConfig, readOrgDatabaseMeta, validateOrgDatabaseKey, } from "./org-db-router.js";
export { DEFAULT_PARSER_FRAMING_MAX_LINES, DEFAULT_PARSER_FRAMING_MAX_RECORD_BYTES, MAX_PARSER_FRAMING_LINES, MAX_PARSER_FRAMING_RECORD_BYTES, } from "./parsers-checks.js";
export { classifyReportingData, getReportingViewState, type ReportingDataState, type ReportingQueryState, type ReportingViewState, reportingQueryKey, } from "./reporting-state.js";
export type { ApiRequester, ApiResponder, AppConditionalRead, CompanyRequestOptions, RequestOptions, ResponseMetadata, } from "./request.js";
export { checkRuntimeReadiness, type RuntimeReadinessCredentialResult, type RuntimeReadinessOAuthConfig, type RuntimeReadinessOptions, type RuntimeReadinessResult, } from "./runtime-readiness.js";
export { type AddSupportMailboxSourceRequest, type AddSupportMessageRequest, type AddSupportStaffNoteRequest, type AssignSupportTicketRequest, type ChangeSupportTicketTagsRequest, type ConnectSupportEnvironmentRequest, type CreateSupportDeskRequest, type CreateSupportDeskResponse, type CreateSupportDownloadLinkInput, type CreateSupportMailboxRequest, type CreateSupportTicketLinkRequest, isSupportUnavailableError, type LinkSupportTicketAccountRequest, type ListSupportDesksResponse, type ListSupportEnvironmentsResponse, type ListSupportMailboxesResponse, type ListSupportMessagesResponse, type ListSupportQueueQuery, type ListSupportQueueResponse, type ListSupportRequestersResponse, type ListSupportSavedRepliesResponse, type ListSupportStaffResponse, type ListSupportTagsResponse, type ListSupportTicketsQuery, type MarkSupportTicketReadRequest, type MergeSupportTicketRequest, type MoveSupportTicketMailboxRequest, type OpenSupportStaffTicketRequest, type OpenSupportTicketRequest, type RenameSupportTagRequest, type ReplySupportStaffTicketRequest, type ResolveSupportTicketRequest, type SaveSupportDraftRequest, type ScheduleSupportStaffReplyRequest, type SetSupportTicketPriorityRequest, type SnoozeSupportTicketRequest, SUPPORT_ERROR_CODES, type SupportAccount, type SupportActiveWriter, type SupportActor, type SupportActorUser, type SupportAttachment, SupportClient, type SupportDelivery, type SupportDesk, type SupportDeskEnvironment, type SupportDeskSettings, type SupportDeskStatus, type SupportDeskTag, type SupportDeskUsage, type SupportDownloadLink, SupportEnvironmentClient, type SupportEnvironmentNoticeStaff, type SupportErasureSummary, SupportError, type SupportExport, type SupportExportCounts, type SupportExportManifest, type SupportFairUseCaps, type SupportHeldMailFailure, type SupportHeldReason, type SupportMailbox, type SupportMailboxSource, type SupportOpenHeldMailResponse, type SupportPublicMessage, type SupportPublicTicketDetail, type SupportQueueLiveGrant, type SupportQueueSummary, type SupportReplyRules, type SupportRequesterSummary, type SupportResponseSender, type SupportSavedReply, type SupportSavedReplyRequest, type SupportScheduledReply, type SupportSourceTestResponse, type SupportStaffDraft, type SupportStaffMember, type SupportStaffMessage, type SupportStaffQueueItem, type SupportStaffTicket, type SupportStaffTicketDetail, type SupportStaffTicketEvent, type SupportTag, type SupportTicketEmailStaff, type SupportTicketEmailStaffMember, type SupportTicketLink, type SupportTicketPriority, type SupportTicketRef, type SupportTicketTagsResponse, type SupportTicketViewer, supportActorFromSignInToken, type TestSupportMailboxSourceRequest, type UpdateSupportDeskSettingsInput, type UpdateSupportMailboxRequest, } from "./support.js";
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
export { createMobileAsyncQueueStorage, createMobileFlushTriggers, type MobileAppState, type MobileFlushTriggerOptions, type MobileKeyValueStorage, type MobileNetwork, type MobileNetworkState, type MobileSubscription, } from "./mobile-adapter.js";
export { createMobileEvent, type MobileEventContext, type MobileEventInput, type MobileNetworkState as MobileEventNetworkState, type MobilePlatform, type MobileSubject, } from "./mobile-context.js";
export { AsyncEventQueue, type AsyncQueueStorage } from "./mobile-queue.js";
export type DogfoodEventInput = {
    eventTypeSlug: string;
    schemaVersion: string;
    /** Leave it out: Custd uses the credential's own company. A different company is refused. */
    companySlug?: string;
    sourceSystem: string;
    sourceCompany: string;
    environment: string;
    correlationId?: string;
    strictPayloadKeys?: boolean;
    payload?: Record<string, unknown>;
};
/**
 * An RFC 9457 problem document as received. Custd sends every required field, but a proxy in front of it may not, so
 * only the first three can be relied on.
 */
export type ProblemDetails = Pick<IngestProblem, "type" | "title" | "status"> & Partial<IngestProblem>;
/**
 * The declarative default data-scope target for one raw upload. Both fields are
 * registered immutable codes supplied as a pair, never numeric identities.
 */
export type RawSourceTarget = {
    subClient: string;
    resource: string;
};
/** One raw, line-delimited upload for the bound parser. */
export type RawIngestRequest = {
    content: string;
    /** Binds the parser executed for every line (X-Parser-UUID). */
    parserUuid: string;
    target?: RawSourceTarget;
    /**
     * Opts the upload into stable admission. Absent means the existing one-shot
     * unkeyed behavior with no safe replay.
     */
    idempotencyKey?: RawRequestIdempotencyKey;
};
/** The caller-supplied raw upload intent. */
export type RawIngestInput = {
    content: string;
    parserUuid: string;
    target?: RawSourceTarget;
};
/**
 * A standard raw-upload idempotency key: `<unix-milliseconds>:<uuid-v4>`. The
 * same key and the same body/parser/target let the backend return the accepted
 * receipt again instead of landing a second copy; a changed intent under the
 * same key is refused with a conflict. It carries no payload or credential.
 */
export type RawRequestIdempotencyKey = string;
/**
 * Mint a fresh key from the current time and a random UUIDv4. Mint it ONCE per
 * request object so a resend reuses the key; a genuinely repeated occurrence
 * needs a new request object and therefore a new key.
 */
export declare function createRawRequestIdempotencyKey(): RawRequestIdempotencyKey;
/** Mint one prepared request with a fresh, retained idempotency key. */
export declare function createRawIngestRequest(input: RawIngestInput): RawIngestRequest;
export type ProducerOAuthConfig = {
    clientId: string;
    clientSecret: string;
    tokenUrl: string;
    audience?: string;
    scopes?: string[];
};
export type RedactedProvisionedProducerCredentials = Omit<ProvisionedProducerCredentials, "clientSecret">;
export type ClientConfig = {
    baseUrl: string;
    /**
     * The environment this process sends from: the default for events that do not
     * declare their own. A credential is expected to carry every environment
     * unless an operator deliberately restricts it.
     */
    environment?: string;
    /** Custd auth/hosting environment ID this app process serves (`CUSTD_ENVIRONMENT_ID`). */
    environmentId?: string;
    /** Custd sign-in OIDC issuer URL (`CUSTD_ISSUER`), used by `client.app.verifier()`. */
    issuer?: string;
    /** Application access-token carrier audience (`CUSTD_APPLICATION_AUDIENCE`). */
    applicationAudience?: string;
    /** Optional native application access-token audience (`CUSTD_APPLICATION_NATIVE_AUDIENCE`). */
    applicationNativeAudience?: string;
    /** Optional server error-capture write key (`CUSTD_ERROR_WRITE_KEY`). */
    errorWriteKey?: string;
    getToken?: (options?: RequestOptions) => string | Promise<string>;
    oauth?: ProducerOAuthConfig;
    fetch?: typeof fetch;
    defaultHeaders?: Record<string, string>;
    /**
     * The client company a system administrator's requests target. Admin and billing routes
     * receive it as the `companySlug` query parameter unless the call names its own;
     * it never opens support context there. The ingest cleanup-job calls take it in the
     * `X-Custd-Effective-Company` header, and the server then requires an active support
     * grant for it.
     * Ordinary tenant callers leave it unset.
     */
    actingCompanySlug?: string;
    retry?: RetryOptions;
    batch?: BatchOptions;
    queue?: QueueOptions;
    compression?: CompressionOptions;
};
export declare class AdminWorkflowError extends Error {
    readonly status: number;
    readonly reason: string;
    readonly code: string;
    readonly safeNextAction: string;
    /** The server's request identifier, to quote in a support request; empty when unknown. */
    readonly requestId: string;
    readonly name = "AdminWorkflowError";
    constructor(status: number, reason: string, code: string, safeNextAction: string, 
    /** The server's request identifier, to quote in a support request; empty when unknown. */
    requestId?: string);
}
export declare class CustdRequestError extends Error {
    readonly status: number | null;
    readonly code: string;
    readonly retryability: "none" | "bounded";
    readonly nextAction: NonNullable<ProblemDetails["nextAction"]>;
    readonly problem?: ProblemDetails | undefined;
    readonly name = "CustdRequestError";
    readonly cause?: unknown;
    /**
     * The server's request identifier, to quote in a support request: X-Request-Id, or the
     * problem's traceId where a browser cannot read that header. Empty when the server never answered.
     */
    readonly requestId: string;
    constructor(status: number | null, code: string, retryability: "none" | "bounded", nextAction: NonNullable<ProblemDetails["nextAction"]>, problem?: ProblemDetails | undefined, options?: {
        cause?: unknown;
        requestId?: string;
    });
    get unavailable(): boolean;
}
/**
 * CustdRawAcceptanceUnknownError reports that a raw upload's acceptance could
 * not be determined: the connection failed before a response arrived, the 202
 * acceptance body was missing or malformed, or the response carried a status
 * that does not prove rejection. The request may or may not have landed, so
 * this error carries no retry guidance (`retryability` "none", `nextAction`
 * "escalate"): there is no verified occurrence identity, and replaying the POST
 * could double-land accepted records. The cause never carries the request
 * payload or a token.
 */
export declare class CustdRawAcceptanceUnknownError extends Error {
    readonly name = "CustdRawAcceptanceUnknownError";
    readonly retryability: "none";
    readonly nextAction: {
        action: "escalate";
    };
    readonly cause?: unknown;
    /** The original operation idempotency key, when the request carried one. */
    readonly operationKey?: RawRequestIdempotencyKey;
    constructor(options?: {
        cause?: unknown;
        operationKey?: RawRequestIdempotencyKey;
    });
}
export type BrokerEnv = Record<string, string | undefined>;
export type BrokerEnvClientOptions = Omit<ClientConfig, "baseUrl" | "getToken" | "oauth"> & {
    baseUrl?: string;
    scopes?: string[];
};
export type AppEnvironmentClientOptions = Omit<ClientConfig, "baseUrl" | "getToken" | "oauth" | "environmentId" | "issuer" | "applicationAudience" | "applicationNativeAudience" | "errorWriteKey"> & {
    scopes?: string[];
};
export type CompressionOptions = {
    enabled?: boolean;
    thresholdBytes?: number;
};
export type RetryOptions = {
    maxAttempts?: number;
    baseDelayMs?: number;
    maxDelayMs?: number;
    jitter?: number;
    retryOnStatuses?: number[];
};
export type BatchOptions = {
    maxBatchSize?: number;
    flushIntervalMs?: number;
};
export type QueueOptions = {
    enabled?: boolean;
    storage?: QueueStorage;
    maxQueueSize?: number;
    flushOnOnline?: boolean;
    flushTriggers?: Array<(flush: () => Promise<void>) => () => void>;
};
export type QueueStorage = {
    load: () => EventEnvelope[];
    save: (events: EventEnvelope[]) => void;
    clear: () => void;
};
/** A 404 on schema audit: the named tenant does not exist. */
export declare const SCHEMA_AUDIT_TENANT_NOT_FOUND_CODE = "schema_audit_tenant_not_found";
/** A 400 on schema audit: the request names no tenantSlug. */
export declare const SCHEMA_AUDIT_TENANT_SLUG_REQUIRED_CODE = "schema_audit_tenant_slug_required";
export type SendTestEventResponse = {
    success: boolean;
    eventUuid: string;
};
export declare class MemoryQueueStorage implements QueueStorage {
    private events;
    load(): EventEnvelope[];
    save(events: EventEnvelope[]): void;
    clear(): void;
}
export declare class LocalStorageQueueStorage implements QueueStorage {
    private key;
    constructor(key?: string);
    load(): EventEnvelope[];
    save(events: EventEnvelope[]): void;
    clear(): void;
}
export declare class CustdClient {
    readonly admin: AdminNamespace;
    readonly app: AppClient;
    readonly provisioning: ProvisioningNamespace;
    readonly reporting: ReportingNamespace;
    readonly schemas: SchemaNamespace;
    readonly analytics: AnalyticsEventClient;
    readonly appHosting: AppHostingClient;
    readonly appNotifications: AppNotificationsClient;
    readonly files: AppFilesClient;
    readonly accounting: AccountingClient;
    readonly projectSecrets: ProjectSecretsClient;
    readonly support: SupportClient;
    readonly accountHelp: AccountHelpClient;
    readonly parsers: ParserClient;
    readonly measurement: MeasurementClient;
    readonly ingestOperations: IngestOperationsClient;
    readonly publicReads: PublicReadClient;
    readonly storefronts: StorefrontClient;
    private baseUrl;
    private getToken;
    private fetchImpl;
    private defaultHeaders;
    private actingCompanySlug;
    private retry;
    private batch;
    private queueEnabled;
    private queueStorage;
    private queue;
    private maxQueueSize;
    private flushOnOnline;
    private onlineHandler;
    private compressionEnabled;
    private compressionThresholdBytes;
    private batchTimer;
    private removeFlushTriggers;
    private oauthToken;
    private readonly config;
    constructor(config: ClientConfig);
    static fromProvisionedProducer(credentials: ProvisionedProducerCredentials): CustdClient;
    static fromBrokerEnv(env: BrokerEnv, options?: BrokerEnvClientOptions): CustdClient;
    /**
     * Builds an application server `CustdClient` from environment variables.
     * Throws an explicit error listing every missing required variable name.
     */
    static fromEnvironment(env?: BrokerEnv, options?: AppEnvironmentClientOptions): CustdClient;
    /**
     * Checks live authority using only the supplied application access token.
     * Never mints or forwards the client's machine credential.
     */
    checkApplicationAuthority(request: ApplicationAuthorityRequest, options?: RequestOptions): Promise<ApplicationAuthorityDecision>;
    private fetchOAuthToken;
    ingestEvent(event: EventEnvelope): Promise<Response>;
    recordHttpEndpointTiming(input: HttpEndpointTimingInput): Promise<undefined | Response>;
    track(event: EventEnvelope): Promise<undefined | Response>;
    enqueue(event: EventEnvelope): void;
    flush(): Promise<void>;
    close(): void;
    /**
     * Upload raw, line-delimited content for the bound parser.
     *
     * X-Parser-UUID binds the parser exactly as direct collectors do. When
     * `target` is supplied its paired subClient/resource codes are appended as
     * query parameters: a declarative default the backend applies to records with
     * no canonical selection and refuses to let override an explicit selection.
     *
     * The route answers 202 Accepted, so the status alone is not success. Read
     * `processed` and `failed` on the returned result.
     *
     * A transport failure or an unusable acceptance body cannot prove whether the
     * upload landed, so it throws {@link CustdRawAcceptanceUnknownError} — which
     * carries no retry guidance — rather than a retryable transport error.
     * Replaying the POST could double-land accepted records; the SDK never retries
     * this operation automatically.
     */
    ingestRawLines(request: RawIngestRequest, options?: RequestOptions): Promise<RawIngestResult>;
    private sendWithRetry;
    private sendBatchWithRetry;
    private encodeBatchBody;
    private assertBatchResponse;
    private batchRejectionMessage;
    private adminDownload;
    private verifiedDownload;
    private auditExportDownload;
    private apiRequest;
    private rootRequest;
    private readJSONResponse;
    /** Sends one call with the client's credential and returns whatever the server answered. */
    private send;
    /** Sends one call and returns its accepted response, a 304, or a status the caller reads itself. */
    private apiResponse;
    /** Sends one call that carries none of the client's own credentials or headers. */
    private publicResponse;
    /**
     * Opens a data-space owner's AI settings session from a handoff, on the broker's hub server.
     * hubOrigin is the broker's registered hub origin; the session never sends this client's credential.
     */
    redeemSiteAIOwnerHandoff(handoff: SiteAIOwnerHandoff, hubOrigin: string, options?: RequestOptions): Promise<SiteAIOwnerSession>;
}
declare class SchemaNamespace extends SchemaCalls {
    sendTestEvent(event: EventEnvelope): Promise<SendTestEventResponse>;
}
/** How the admin clients send their calls and read their files. */
type AdminTransport = {
    request: ApiRequester;
    respond: ApiResponder;
    /** Also returns a refused import (422), whose body holds the refused rows. */
    respondToImport: ApiResponder;
    /** Sends a path from the host, not below /api/v1. */
    requestRoot: ApiRequester;
    downloadOffboarding: (path: string, options?: RequestOptions) => Promise<OffboardingDownloadStream>;
    downloadSubjectExport: (path: string, options?: RequestOptions) => Promise<SubjectExportDownloadStream>;
    downloadAuditExport: (path: string, options?: RequestOptions) => Promise<AdminAuditExportResponse>;
};
declare class AdminNamespace {
    readonly dataLabels: DataLabelAdminClient;
    readonly dataScopes: DataScopeAdminClient;
    readonly tenants: AdminTenantNamespace;
    readonly lifecycle: BackendLifecycleClient;
    readonly clientSetup: ClientSetupClient;
    readonly oauthClients: AdminOAuthClientNamespace;
    readonly sites: AdminSiteNamespace;
    readonly siteDomains: SiteDomainAdminClient;
    readonly siteInsights: SiteInsightsAdminClient;
    readonly schemas: AdminSchemaNamespace;
    readonly measurement: AdminMeasurementNamespace;
    readonly predictions: PredictionAdminClient;
    readonly privacy: AdminPrivacyNamespace;
    readonly retention: RetentionClient;
    readonly storageAlerts: AdminStorageAlertsNamespace;
    readonly audit: AdminAuditNamespace;
    readonly offboarding: OffboardingClient;
    readonly reportingPacks: AdminReportingPacksNamespace;
    readonly tenantStorage: TenantStorageClient;
    readonly subjectExports: SubjectExportClient;
    readonly privacyErasures: PrivacyErasureClient;
    readonly timePlans: TimePlanAdminClient;
    readonly usage: UsageAdminClient;
    readonly authProjects: AuthProjectAdminClient;
    readonly workflowTimings: WorkflowTimingAdminClient;
    readonly users: AdminUserAdminClient;
    readonly uncertaintyModels: UncertaintyModelAdminClient;
    readonly companyRoles: CompanyRoleAdminClient;
    readonly superusers: SuperuserAdminClient;
    readonly impersonation: ImpersonationAdminClient;
    readonly system: SystemAdminClient;
    readonly environmentPolicy: EnvironmentPolicyAdminClient;
    readonly machineAccess: MachineAccessAdminClient;
    readonly rls: RlsAdminClient;
    readonly oauthClientAdmissions: OAuthClientAdmissionAdminClient;
    readonly sdkUsage: SdkUsageAdminClient;
    readonly ingestClaims: IngestClaimAdminClient;
    readonly accountingEvidence: AccountingEvidenceAdminClient;
    readonly webhooks: NotificationWebhookAdminClient;
    readonly notificationDestinations: NotificationDestinationAdminClient;
    readonly emailRelay: EmailRelayAdminClient;
    readonly mcpApprovals: McpApprovalAdminClient;
    readonly campaignEmail: CampaignEmailAdminClient;
    readonly eventTypes: EventTypeAdminClient;
    readonly errorIssues: ErrorIssueAdminClient;
    readonly managedAudit: ManagedAuditAdminClient;
    readonly protectedDomains: ProtectedDomainAdminClient;
    readonly protectedDomainSync: ProtectedDomainSyncClient;
    readonly domains: CompanyDomainAdminClient;
    readonly domainReleases: DomainReleaseAdminClient;
    constructor({ request, respond, respondToImport, requestRoot, downloadOffboarding, downloadSubjectExport, downloadAuditExport, }: AdminTransport);
}
declare class ProvisioningNamespace {
    readonly dataSpaces: ProvisioningDataSpaceNamespace;
    readonly producers: ProvisioningProducerNamespace;
    readonly reservations: ProvisioningReservationsNamespace;
    constructor(request: ApiRequester);
}
export type PrepareEventMode = "producer" | "browser-cookieless";
export type PrepareEventOptions = {
    mode?: PrepareEventMode;
};
export declare function redactedProvisionedProducer(credentials: ProvisionedProducerCredentials): RedactedProvisionedProducerCredentials;
export declare function validateEvent(event: EventEnvelope): void;
/** Reserved envelope label carrying a declared environment. */
export declare const environmentLabelKey = "custd.environment";
/**
 * Checks a declared environment against the contract ingest applies, so a
 * rejected declaration fails locally instead of failing the event at the API.
 */
export declare function validateEnvironmentValue(value: string): void;
/**
 * Stamps the effective environment onto the envelope labels. An event-level
 * declaration wins over the client default, and a label the caller set is never
 * overwritten.
 */
export declare function applyEnvironmentLabel(event: EventEnvelope, clientEnvironment?: string): void;
export declare function validateBrowserEvent(event: EventEnvelope): void;
export declare function createDogfoodEvent(input: DogfoodEventInput): EventEnvelope;
export declare function prepareEvent(event: EventEnvelope, options?: PrepareEventOptions): EventEnvelope;
export declare class RetryableError extends Error {
}
export declare class CustdProblemError extends Error {
    readonly problem?: ProblemDetails;
    readonly failures: EventResult[];
    constructor(message: string, problem?: ProblemDetails, failures?: EventResult[]);
}
export declare function normalizeRetryOptions(options?: RetryOptions): Required<RetryOptions>;
export declare function withRetry<T>(options: Required<RetryOptions>, op: () => Promise<T>): Promise<T>;
/** Opaque per-event identity, including runtimes without Web Crypto. Not an authentication token. */
export declare function createEventId(): string;
export type { AdminAuditExportResponse } from "./admin-audit.js";
export * from "./admin-auth-project-deletion-constants.js";
export * from "./admin-auth-project-domains-constants.js";
export * from "./admin-campaign-email.js";
export { validateClientSetupManifest } from "./admin-client-setup-checks.js";
export * from "./admin-company-domains-constants.js";
export * from "./admin-domain-releases-constants.js";
export * from "./admin-error-issue-calls.js";
export * from "./admin-machine-access-constants.js";
export * from "./admin-measurement-projects.js";
export { DOMAIN_CHECK_UNAVAILABLE_CODE, DOMAIN_PROTECTED_CODE, PROTECTED_DOMAIN_EXCEPTION_NOT_FOUND_CODE, PROTECTED_DOMAIN_NAME_INVALID_CODE, PROTECTED_DOMAIN_NOT_FOUND_CODE, PROTECTED_DOMAIN_RANKING_CODE, } from "./admin-protected-domains-constants.js";
export * from "./app-account.js";
export { MAX_IDEMPOTENCY_LOOKUP_KEYS } from "./app-files-checks.js";
export { APP_HOSTING_PROBLEM_CODES, type AppHostingProblemCode, } from "./app-hosting-checks.js";
export { BROWSER_CAPTURE_MECHANISMS, type BrowserCaptureMechanism, type CaptureExceptionRequest, type CaptureMessageRequest, createErrorCaptureClientFromEnv, createErrorCaptureConfigFromEnv, createErrorCaptureEvent, ErrorCaptureClient, type ErrorCaptureConfig, type ErrorCaptureEnvOptions, type ErrorCaptureEvent, type ErrorCaptureEventConfig, type ErrorCaptureResult, type ErrorFrame, hashUserKey, installBrowserErrorCapture, installNativeErrorCapture, installNativeUnhandledRejectionCapture, type NativeErrorHandler, type NativeErrorSource, type NativeRejectionTracker, } from "./error-capture.js";
export * from "./generated.js";
export * from "./ingest-operations.js";
export * from "./measurement.js";
export { buildAllowlistedMobileErrorPayload, type CaptureStartupErrorOptions, extractMobileErrorFrames, type InstallReactNativeErrorCaptureOptions, installReactNativeErrorCapture, MobileErrorCaptureClient, type MobileErrorCaptureConfig, type MobileErrorCaptureResult, type ReactNativeErrorCaptureHandle, type ReactNativeErrorUtils, type ReactNativeRejectionTarget, } from "./mobile-error-capture.js";
export * from "./oauth-purposes.js";
export * from "./public-reads-constants.js";
export { type ResourceUsageReading, resourceUsageDelayMs, resourceUsageIntervalMs, type WatchResourceUsageOptions, watchResourceUsage, } from "./resource-usage.js";
export { SiteAIOwnerSession, type SiteAIOwnerTransport } from "./site-ai-owner.js";
export * from "./site-monitor-reports.js";
