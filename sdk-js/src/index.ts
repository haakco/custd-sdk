import { AccountHelpClient } from "./account-help.js";
import { AccountingClient } from "./accounting.js";
import { withActingCompany } from "./acting-company.js";
import { AccountingEvidenceAdminClient } from "./admin-accounting-evidence.js";
import { type AdminAuditExportResponse, AdminAuditNamespace } from "./admin-audit.js";
import { AuthProjectAdminClient } from "./admin-auth-projects.js";
import { CampaignEmailAdminClient } from "./admin-campaign-email.js";
import { ClientSetupClient } from "./admin-client-setup.js";
import { CompanyDomainAdminClient } from "./admin-company-domains.js";
import { CompanyRoleAdminClient } from "./admin-company-roles.js";
import { DataLabelAdminClient } from "./admin-data-labels.js";
import { DataScopeAdminClient } from "./admin-data-scopes.js";
import { validDataScopeCode } from "./admin-data-scopes-checks.js";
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
import {
  responseDownloadStream,
  type VerifiedDownloadStream,
  verifiedResponseDownloadStream,
} from "./download-stream.js";
import { createHttpEndpointTimingEvent, type HttpEndpointTimingInput } from "./http-endpoint-timing.js";
import { IngestOperationsClient } from "./ingest-operations.js";
import type { EventBatchResponse, EventResult, IngestProblem, RawIngestResult } from "./ingest-types.js";
import { MeasurementClient } from "./measurement.js";
import { basicAuthorization } from "./oauth.js";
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
import { isLocalHostname } from "./secure-url.js";
import type { ProvisionedProducerCredentials } from "./shared-types.js";
import { redeemSiteAIOwnerHandoff, type SiteAIOwnerSession } from "./site-ai-owner.js";
import { StorefrontClient } from "./storefront.js";
import { SupportClient } from "./support.js";
import { SDK_IDENTITY } from "./version.js";

export {
  PROCESSING_MERGE_STRATEGIES,
  type ProcessingMergeResult,
  type ProcessingMergeStats,
  type ProcessingMergeStrategy,
  threeWayMerge,
} from "./admin-app-processing.js";
export {
  APP_REALTIME_PUBLISH_DEFAULT_TIMEOUT_MS,
  APP_REALTIME_STATES,
  type AppRealtimeChange,
  type AppRealtimeGrant,
  type AppRealtimeGrantRequest,
  type AppRealtimeLimits,
  type AppRealtimePublishBatch,
  type AppRealtimePublishResult,
  type AppRealtimeState,
  type AppRealtimeStatus,
  type AppRealtimeWindowCounts,
} from "./admin-app-realtime.js";
export { APP_WRITE_PROBLEM_CODES, type AppWriteProblemCode } from "./admin-app-writes.js";
export { APP_ERROR_CODES } from "./admin-apps.js";
export {
  type ApplicationIdentityTraitValue,
  AuthProjectAdminClient,
  AuthProjectRealmNotConvergedError,
  AuthProjectRealmProvisionError,
  type AuthProjectRealmProvisionReceipt,
  type AuthProjectRealmProvisionRequest,
  type AuthProjectRealmStep,
  type ProcessingCsvExportRequest,
  type ProcessingCsvExportResult,
  parsePrincipalImportCsv,
} from "./admin-auth-projects.js";
export { CampaignContactCSVImportError } from "./admin-campaign-email.js";
export {
  type ClientSetupApplyAndWaitOptions,
  type ClientSetupApplyAndWaitResult,
  type ClientSetupApplyOptions,
  ClientSetupClient,
} from "./admin-client-setup.js";
export { validDataScopeCode, validDataScopeName } from "./admin-data-scopes-checks.js";
export {
  OffboardingClient,
  type OffboardingDownloadResponse,
  type OffboardingDownloadStream,
} from "./admin-offboarding.js";
export {
  PrivacyErasureClient,
  PrivacyErasureError,
  type PrivacyErasureRetryClassification,
  type PrivacyErasureWaitOptions,
} from "./admin-privacy-erasures.js";
export {
  SITE_ANALYTICS_CONNECTION_NOT_FOUND_CODE,
  SITE_ANALYTICS_PROPERTY_INVALID_CODE,
  SITE_ANALYTICS_PROVIDER_GA4,
} from "./admin-site-analytics.js";
export {
  SITE_AUDIT_PAGES_DEFAULT_LIMIT,
  SITE_AUDIT_PAGES_MAX_LIMIT,
  SITE_LIGHTHOUSE_MAX_EXTRA_PAGES,
  SITE_LIGHTHOUSE_PAGE_NOT_EXTRA_CODE,
} from "./admin-site-audit-pages.js";
export {
  SITE_CAMPAIGN_LINK_LIMIT_CODE,
  SITE_CAMPAIGN_LINK_TAKEN_CODE,
  SITE_CAMPAIGN_LINKS_MAX,
} from "./admin-site-campaign-links.js";
export {
  SITE_DOMAIN_NOT_VERIFIED_CODE,
  SITE_SEARCH_CONNECTION_NOT_FOUND_CODE,
  SITE_SEARCH_NOT_CONFIGURED_CODE,
  SITE_SEARCH_RETRY_NOT_FAILING_CODE,
  SiteDomainAdminClient,
} from "./admin-site-domains.js";
export {
  SITE_INSIGHTS_EXPORT_SCHEMA,
  SITE_INSIGHTS_EXPORT_SEARCH_METRICS_MAX_LIMIT,
} from "./admin-site-export.js";
export {
  SITE_CHOICE_REQUIRED_CODE,
  SITE_INDEXNOW_DOMAIN_UNVERIFIED_CODE,
  SITE_INDEXNOW_KEY_UNVERIFIED_CODE,
  SITE_INDEXNOW_LIMIT_CODE,
  SITE_INDEXNOW_NOT_ENABLED_CODE,
  SITE_INDEXNOW_URLS_INVALID_CODE,
  SITE_PAGE_NOT_ON_DOMAIN_CODE,
  SITE_PAGE_NOT_READ_CODE,
  SITE_PAGE_RECHECK_LIMIT_CODE,
  SITE_PAGE_RECHECK_READ_LIMIT,
  SITE_SEARCH_INSPECTION_LIMIT_CODE,
  SITE_SEARCH_INSPECTION_NOT_CONNECTED_CODE,
  SITE_SEARCH_INSPECTION_URL_INVALID_CODE,
} from "./admin-site-insights.js";
export { SiteInsightsTaskName } from "./admin-site-insights-tasks-constants.js";
export {
  SITE_NEXT_ACTIONS_MAX,
  SiteNextActionKind,
  SiteNextActionPlace,
  SiteNotChecked,
} from "./admin-site-next-actions.js";
export {
  SITE_RANKINGS_DAYS_INVALID_CODE,
  SITE_RANKINGS_DEFAULT_DAYS,
  SITE_RANKINGS_MAX_DAYS,
  SITE_TRACKED_KEYWORD_ALL,
  SITE_TRACKED_KEYWORD_DEFAULT_NOTIFY_POSITION,
  SITE_TRACKED_KEYWORD_DUPLICATE_CODE,
  SITE_TRACKED_KEYWORD_INVALID_CODE,
  SITE_TRACKED_KEYWORD_LIMIT_CODE,
  SITE_TRACKED_KEYWORD_NOT_FOUND_CODE,
  SITE_TRACKED_KEYWORDS_MAX,
  SiteRankDevice,
} from "./admin-site-rankings.js";
export {
  SAVED_SITE_REPORT_LIMIT_CODE,
  SAVED_SITE_REPORT_NAME_TAKEN_CODE,
  SITE_SAVED_REPORTS_MAX,
} from "./admin-site-saved-reports.js";
export {
  SEARCH_POOL_MIN_CONTRIBUTORS,
  SEARCH_POOL_MIN_IMPRESSIONS,
  SEARCH_POOL_QUERIES_DEFAULT_LIMIT,
  SEARCH_POOL_QUERIES_MAX_LIMIT,
  SEARCH_POOL_SEARCH_MAX_LENGTH,
  SEARCH_POOL_TERMS_VERSION,
  SEARCH_POOL_WINDOW_DAYS,
  SITE_SEARCH_POOL_NOT_JOINED_CODE,
  SITE_SEARCH_POOL_QUERY_INVALID_CODE,
  SITE_SEARCH_POOL_SETTING_INVALID_CODE,
  SITE_SEARCH_POOL_SITE_BOUND_CODE,
} from "./admin-site-search-pool.js";
export {
  SITE_FINDING_IMPACT_DEFAULT_DAYS,
  SITE_FINDING_IMPACT_MAX_DAYS,
  SITE_FINDING_IMPACT_MIN_DAYS,
  SITE_SEARCH_VALUE_DEFAULT_DAYS,
  SITE_SEARCH_VALUE_MAX_DAYS,
  SITE_SEARCH_VALUE_MAX_GOALS,
  SITE_SEARCH_VALUE_MAX_PAGES,
} from "./admin-site-search-value.js";
export { siteStatusPagePublicUrl } from "./admin-site-status-page.js";
export {
  ACCESS_LOG_HOUR_INVALID_CODE,
  TRAFFIC_OTHER_KEY,
} from "./admin-site-traffic.js";
export {
  SITE_KEYWORD_DEMAND_SOURCE_BING,
  SITE_KEYWORD_LIST_LIMIT_CODE,
  SITE_KEYWORD_LIST_NOT_FOUND_CODE,
  SiteWebPageSource,
} from "./admin-site-web-data.js";
export {
  SubjectExportClient,
  type SubjectExportDownload,
  type SubjectExportDownloadStream,
} from "./admin-subject-exports.js";
export { validateTimePlanDefinition } from "./admin-timeplans-checks.js";
export { USAGE_DEFAULT_LIMIT, USAGE_MAX_LIMIT } from "./admin-usage-checks.js";
export { ADMIN_USER_ROLES, type AdminUserRole } from "./admin-users-constants.js";
export {
  ANALYTICS_MAX_LABEL_FILTERS,
  ANALYTICS_MAX_RANGE_DAYS,
  ANALYTICS_RANGE_GROUP_BY,
} from "./analytics-events-checks.js";
export {
  AppAuditClient,
  AppAuthorityClient,
  AppClient,
  type AppClientDeps,
  type AppEnvironmentConfig,
  type ApplicationAuthorityDecision,
  type ApplicationAuthorityRequest,
  AppProcessingClient,
  AppRealtimeClient,
  AppUsageClient,
} from "./app-client.js";
export {
  type AppFileReplaceContentOptions,
  AppFilesClient,
  type AppFileUploadOptions,
  type BulkImportFileFailure,
  type BulkImportFileItem,
  type BulkImportFilesOptions,
  type BulkImportFilesProgress,
  type BulkImportFilesResult,
  DEFAULT_BULK_IMPORT_CONCURRENCY,
  type DownloadFileByGrantQuery,
} from "./app-files.js";
export {
  APP_CHANNEL_WATCH_MODES,
  APP_LIVE_DEFAULT_INTERVAL_MS,
  APP_LIVE_PUSHED_INTERVAL_MS,
  type AppChannelChangeEvent,
  type AppChannelChangeReason,
  type AppChannelWatchHandle,
  type AppChannelWatchMode,
  type AppChannelWatchState,
  type WatchChannelOptions,
  watchChannel,
} from "./app-live.js";
export {
  APP_REALTIME_PATH,
  type AppChannelPushEvents,
  type AppChannelPushTarget,
  AppPushChannel,
  type AppWebSocket,
  type AppWebSocketFactory,
  appRealtimeUrl,
  globalWebSocketFactory,
} from "./app-push.js";
export {
  AppApiKeysClient,
  AppEntitlementsClient,
  AppFeatureFlagsClient,
  AppImportsClient,
  AppInboxClient,
  AppJobsClient,
  AppPdfClient,
  AppSearchClient,
  AppTeamsClient,
  AppWebhooksClient,
  DURABLE_JOB_PROBLEM_CODES,
  type DurableJobProblemCode,
} from "./app-steps-2-to-6.js";
export {
  APP_USER_GATEWAY_PREFIX,
  AppUserGateway,
  type AppUserGatewayConfig,
  type AppUserGatewayErrorCode,
  type AppUserGatewayImports,
  type AppUserGatewayRequest,
  type AppUserGatewayResponse,
  type AppUserImportedRow,
  type AppUserImportField,
} from "./app-user-gateway.js";
export {
  APPLICATION_IDENTITY_SCOPES,
  type ApplicationIdentityAddressClaim,
  type ApplicationIdentityClaims,
  parseApplicationIdentityClaims,
  readApplicationIdentityClaims,
} from "./application-identity-claims.js";
export {
  APPLICATION_TOKEN_ERROR_CODES,
  type ApplicationPrincipal,
  ApplicationTokenKeysUnavailableError,
  type ApplicationTokenMiddleware,
  type ApplicationTokenMiddlewareNext,
  type ApplicationTokenMiddlewareRequest,
  type ApplicationTokenMiddlewareResponse,
  ApplicationTokenRefusedError,
  ApplicationTokenVerifier,
  type ApplicationTokenVerifierConfig,
  applicationAudienceGroup,
  hasAllPermissions,
  hasAnyPermission,
  hasPermission,
} from "./application-token-verifier.js";
export {
  BackendLifecycleClient,
  type BackendLifecycleDownloader,
  type CompleteOffboardingOptions,
  type CompleteOffboardingResult,
  createVerifiedOffboardingExportReceiver,
  type OneTimeCredentialSecret,
  type PersistOffboardingExport,
  type PersistOneTimeCredentialSecret,
  type ReceiveAndVerifyOffboardingExport,
  type RotateCredentialOptions,
  type RotateCredentialResult,
  type VerifiedExportReceiverOptions,
  type VerifyZeroState,
  type ZeroStateReconciliationOptions,
  type ZeroStateReconciliationResult,
} from "./backend-lifecycle.js";
export {
  BrowserSignIn,
  type BrowserSignInConfig,
  type BrowserSignInEndpoints,
  type CustdDiscoveryDocument,
  type CustdDiscoverySignIn,
  createSignInCodeChallenge,
  DEFAULT_SIGN_IN_SCOPES,
  SIGN_IN_ERROR_CODES,
  SIGN_IN_STATUSES,
  type SignInCompletion,
  type SignInDiscoveryOptions,
  SignInError,
  type SignInErrorCode,
  type SignInRestoreResult,
  type SignInSession,
  type SignInStart,
  type SignInStartOptions,
  type SignInState,
  type SignInStatus,
  type SignInStorage,
  type SignOutOptions,
  type SignOutResult,
  signInConfigFromDiscovery,
} from "./browser-sign-in.js";
export {
  CUSTD_JOB_SIGNATURE_HEADER,
  CUSTD_JOB_SIGNATURE_PREVIOUS_HEADER,
  CUSTD_NOTIFICATION_SIGNATURE_HEADER,
  CUSTD_NOTIFICATION_TIMESTAMP_HEADER,
  CUSTD_WEBHOOK_SIGNATURE_HEADER,
  type CustdNotificationSignatureInput,
  type CustdSignatureInput,
  verifyCustdNotificationSignature,
  verifyCustdSignature,
} from "./custd-signature.js";
export type { CustdDownloadStream } from "./download-stream.js";
export {
  type CreateEndpointTimingMiddlewareOptions,
  createEndpointTimingMiddleware,
  createHttpEndpointTimingEvent,
  type EndpointTimingMiddlewareRequest,
  type EndpointTimingMiddlewareResponse,
  type EndpointTimingTrackClient,
  HTTP_ENDPOINT_TIMING_EVENT_TYPE_SLUG,
  HTTP_ENDPOINT_TIMING_MAX_OCCURRED_AT_LENGTH,
  HTTP_ENDPOINT_TIMING_MAX_ROUTE_LENGTH,
  HTTP_ENDPOINT_TIMING_MAX_SERVICE_LENGTH,
  HTTP_ENDPOINT_TIMING_METHODS,
  HTTP_ENDPOINT_TIMING_SCHEMA_VERSION,
  HTTP_ENDPOINT_TIMING_STATUS_CLASSES,
  type HttpEndpointTimingInput,
  type HttpEndpointTimingMethod,
  type HttpEndpointTimingPayload,
  type HttpEndpointTimingStatusClass,
  sanitizeEndpointTimingRoute,
  statusClassFromHttpStatus,
} from "./http-endpoint-timing.js";
export {
  DEFAULT_HOSTING_DATABASE_CREDENTIALS_DIR,
  DEFAULT_ORG_DB_IDLE_TTL_MS,
  DEFAULT_ORG_DB_REFRESH_INTERVAL_MS,
  defaultOrgDBRouterConfig,
  ENV_HOSTING_DATABASE_CREDENTIALS_DIR,
  formatOrgDatabaseCredential,
  ORG_DATABASE_SCHEMA_VERSION,
  type OrgDatabaseCredential,
  OrgDatabaseInvalidKeyError,
  type OrgDatabaseMeta,
  OrgDatabaseRouterClosedError,
  OrgDatabaseUnavailableError,
  OrgDBRouter,
  type OrgDBRouterConfig,
  readOrgDatabaseMeta,
  validateOrgDatabaseKey,
} from "./org-db-router.js";
export {
  DEFAULT_PARSER_FRAMING_MAX_LINES,
  DEFAULT_PARSER_FRAMING_MAX_RECORD_BYTES,
  MAX_PARSER_FRAMING_LINES,
  MAX_PARSER_FRAMING_RECORD_BYTES,
} from "./parsers-checks.js";
export {
  classifyReportingData,
  getReportingViewState,
  type ReportingDataState,
  type ReportingQueryState,
  type ReportingViewState,
  reportingQueryKey,
} from "./reporting-state.js";
export type {
  ApiRequester,
  ApiResponder,
  AppConditionalRead,
  CompanyRequestOptions,
  RequestOptions,
  ResponseMetadata,
} from "./request.js";
export {
  checkRuntimeReadiness,
  type RuntimeReadinessCredentialResult,
  type RuntimeReadinessOAuthConfig,
  type RuntimeReadinessOptions,
  type RuntimeReadinessResult,
} from "./runtime-readiness.js";
export {
  type AddSupportMailboxSourceRequest,
  type AddSupportMessageRequest,
  type AddSupportStaffNoteRequest,
  type AssignSupportTicketRequest,
  type ChangeSupportTicketTagsRequest,
  type ConnectSupportEnvironmentRequest,
  type CreateSupportDeskRequest,
  type CreateSupportDeskResponse,
  type CreateSupportDownloadLinkInput,
  type CreateSupportMailboxRequest,
  type CreateSupportTicketLinkRequest,
  isSupportUnavailableError,
  type LinkSupportTicketAccountRequest,
  type ListSupportDesksResponse,
  type ListSupportEnvironmentsResponse,
  type ListSupportMailboxesResponse,
  type ListSupportMessagesResponse,
  type ListSupportQueueQuery,
  type ListSupportQueueResponse,
  type ListSupportRequestersResponse,
  type ListSupportSavedRepliesResponse,
  type ListSupportStaffResponse,
  type ListSupportTagsResponse,
  type ListSupportTicketsQuery,
  type MarkSupportTicketReadRequest,
  type MergeSupportTicketRequest,
  type MoveSupportTicketMailboxRequest,
  type OpenSupportStaffTicketRequest,
  type OpenSupportTicketRequest,
  type RenameSupportTagRequest,
  type ReplySupportStaffTicketRequest,
  type ResolveSupportTicketRequest,
  type SaveSupportDraftRequest,
  type ScheduleSupportStaffReplyRequest,
  type SetSupportTicketPriorityRequest,
  type SnoozeSupportTicketRequest,
  SUPPORT_ERROR_CODES,
  type SupportAccount,
  type SupportActiveWriter,
  type SupportActor,
  type SupportActorUser,
  type SupportAttachment,
  SupportClient,
  type SupportDelivery,
  type SupportDesk,
  type SupportDeskEnvironment,
  type SupportDeskSettings,
  type SupportDeskStatus,
  type SupportDeskTag,
  type SupportDeskUsage,
  type SupportDownloadLink,
  SupportEnvironmentClient,
  type SupportEnvironmentNoticeStaff,
  type SupportErasureSummary,
  SupportError,
  type SupportExport,
  type SupportExportCounts,
  type SupportExportManifest,
  type SupportFairUseCaps,
  type SupportHeldMailFailure,
  type SupportHeldReason,
  type SupportMailbox,
  type SupportMailboxSource,
  type SupportOpenHeldMailResponse,
  type SupportPublicMessage,
  type SupportPublicTicketDetail,
  type SupportQueueLiveGrant,
  type SupportQueueSummary,
  type SupportReplyRules,
  type SupportRequesterSummary,
  type SupportResponseSender,
  type SupportSavedReply,
  type SupportSavedReplyRequest,
  type SupportScheduledReply,
  type SupportSourceTestResponse,
  type SupportStaffDraft,
  type SupportStaffMember,
  type SupportStaffMessage,
  type SupportStaffQueueItem,
  type SupportStaffTicket,
  type SupportStaffTicketDetail,
  type SupportStaffTicketEvent,
  type SupportTag,
  type SupportTicketEmailStaff,
  type SupportTicketEmailStaffMember,
  type SupportTicketLink,
  type SupportTicketPriority,
  type SupportTicketRef,
  type SupportTicketTagsResponse,
  type SupportTicketViewer,
  supportActorFromSignInToken,
  type TestSupportMailboxSourceRequest,
  type UpdateSupportDeskSettingsInput,
  type UpdateSupportMailboxRequest,
} from "./support.js";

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

export {
  createMobileAsyncQueueStorage,
  createMobileFlushTriggers,
  type MobileAppState,
  type MobileFlushTriggerOptions,
  type MobileKeyValueStorage,
  type MobileNetwork,
  type MobileNetworkState,
  type MobileSubscription,
} from "./mobile-adapter.js";
export {
  createMobileEvent,
  type MobileEventContext,
  type MobileEventInput,
  type MobileNetworkState as MobileEventNetworkState,
  type MobilePlatform,
  type MobileSubject,
} from "./mobile-context.js";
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
export function createRawRequestIdempotencyKey(): RawRequestIdempotencyKey {
  return `${Date.now()}:${randomUUID()}`;
}

/** Mint one prepared request with a fresh, retained idempotency key. */
export function createRawIngestRequest(input: RawIngestInput): RawIngestRequest {
  return { ...input, idempotencyKey: createRawRequestIdempotencyKey() };
}

export type ProducerOAuthConfig = {
  clientId: string;
  clientSecret: string;
  tokenUrl: string;
  audience?: string;
  scopes?: string[];
};

// RedactedProvisionedProducerCredentials is the display-safe view of a
// provisioned producer bundle, omitting the client secret.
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

export class AdminWorkflowError extends Error {
  readonly name = "AdminWorkflowError";

  constructor(
    readonly status: number,
    readonly reason: string,
    readonly code: string,
    readonly safeNextAction: string,
    /** The server's request identifier, to quote in a support request; empty when unknown. */
    readonly requestId = "",
  ) {
    let message = `custd: ${reason || "admin workflow request failed"} (status ${status})`;
    if (code) message += ` [code=${code}]`;
    if (safeNextAction) message += ` [safeNextAction=${safeNextAction}]`;
    super(message);
  }
}

export class CustdRequestError extends Error {
  readonly name = "CustdRequestError";
  readonly cause?: unknown;
  /**
   * The server's request identifier, to quote in a support request: X-Request-Id, or the
   * problem's traceId where a browser cannot read that header. Empty when the server never answered.
   */
  readonly requestId: string;

  constructor(
    readonly status: number | null,
    readonly code: string,
    readonly retryability: "none" | "bounded",
    readonly nextAction: NonNullable<ProblemDetails["nextAction"]>,
    readonly problem?: ProblemDetails,
    options?: { cause?: unknown; requestId?: string },
  ) {
    super(`custd: request failed [code=${code}]`);
    this.cause = options?.cause;
    this.requestId = options?.requestId ?? problem?.traceId ?? "";
  }

  get unavailable(): boolean {
    return (
      this.code === "oauth_unavailable" ||
      this.status === null ||
      this.status === 429 ||
      (this.status !== null && this.status >= 500)
    );
  }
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
export class CustdRawAcceptanceUnknownError extends Error {
  readonly name = "CustdRawAcceptanceUnknownError";
  readonly retryability = "none" as const;
  readonly nextAction = { action: "escalate" as const };
  readonly cause?: unknown;
  /** The original operation idempotency key, when the request carried one. */
  readonly operationKey?: RawRequestIdempotencyKey;

  constructor(options?: { cause?: unknown; operationKey?: RawRequestIdempotencyKey }) {
    super("custd: raw upload acceptance is unknown; the request may or may not have landed and must not be replayed");
    this.cause = options?.cause;
    this.operationKey = options?.operationKey;
  }
}
export type BrokerEnv = Record<string, string | undefined>;

export type BrokerEnvClientOptions = Omit<ClientConfig, "baseUrl" | "getToken" | "oauth"> & {
  baseUrl?: string;
  scopes?: string[];
};

export type AppEnvironmentClientOptions = Omit<
  ClientConfig,
  | "baseUrl"
  | "getToken"
  | "oauth"
  | "environmentId"
  | "issuer"
  | "applicationAudience"
  | "applicationNativeAudience"
  | "errorWriteKey"
> & {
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
export const SCHEMA_AUDIT_TENANT_NOT_FOUND_CODE = "schema_audit_tenant_not_found";
/** A 400 on schema audit: the request names no tenantSlug. */
export const SCHEMA_AUDIT_TENANT_SLUG_REQUIRED_CODE = "schema_audit_tenant_slug_required";

export type SendTestEventResponse = {
  success: boolean;
  eventUuid: string;
};

export class MemoryQueueStorage implements QueueStorage {
  private events: EventEnvelope[] = [];

  load(): EventEnvelope[] {
    return [...this.events];
  }

  save(events: EventEnvelope[]): void {
    this.events = [...events];
  }

  clear(): void {
    this.events = [];
  }
}

export class LocalStorageQueueStorage implements QueueStorage {
  private key: string;

  constructor(key = "custd_event_queue") {
    this.key = key;
  }

  load(): EventEnvelope[] {
    if (typeof localStorage === "undefined") {
      return [];
    }
    const raw = localStorage.getItem(this.key);
    if (!raw) {
      return [];
    }
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed as EventEnvelope[];
      }
    } catch {
      return [];
    }
    return [];
  }

  save(events: EventEnvelope[]): void {
    if (typeof localStorage === "undefined") {
      return;
    }
    localStorage.setItem(this.key, JSON.stringify(events));
  }

  clear(): void {
    if (typeof localStorage === "undefined") {
      return;
    }
    localStorage.removeItem(this.key);
  }
}

export class CustdClient {
  public readonly admin: AdminNamespace;
  public readonly app: AppClient;
  public readonly provisioning: ProvisioningNamespace;
  public readonly reporting: ReportingNamespace;
  public readonly schemas: SchemaNamespace;
  public readonly analytics: AnalyticsEventClient;
  public readonly appHosting: AppHostingClient;
  public readonly appNotifications: AppNotificationsClient;
  public readonly files: AppFilesClient;
  public readonly accounting: AccountingClient;
  public readonly projectSecrets: ProjectSecretsClient;
  public readonly support: SupportClient;
  public readonly accountHelp: AccountHelpClient;
  public readonly parsers: ParserClient;
  public readonly measurement: MeasurementClient;
  public readonly ingestOperations: IngestOperationsClient;
  public readonly publicReads: PublicReadClient;
  public readonly storefronts: StorefrontClient;
  private baseUrl: string;
  private getToken: (options?: RequestOptions) => string | Promise<string>;
  private fetchImpl: typeof fetch;
  private defaultHeaders: Record<string, string>;
  private actingCompanySlug: string;
  private retry: Required<RetryOptions>;
  private batch: BatchOptions | undefined;
  private queueEnabled: boolean;
  private queueStorage: QueueStorage;
  private queue: EventEnvelope[] = [];
  private maxQueueSize: number;
  private flushOnOnline: boolean;
  private onlineHandler: (() => void) | null = null;
  private compressionEnabled: boolean;
  private compressionThresholdBytes: number;
  private batchTimer: ReturnType<typeof setInterval> | null = null;
  private removeFlushTriggers: Array<() => void> = [];
  private oauthToken: { value: string; expiresAtMs: number } | null = null;

  private readonly config: ClientConfig;

  constructor(config: ClientConfig) {
    this.config = config;
    this.baseUrl = config.baseUrl.replace(/\/$/, "");
    const fetchImpl = config.fetch ?? globalThis.fetch;
    this.fetchImpl = (input, init) => fetchImpl(input, init);
    assertSecureOrLocalHTTP(this.baseUrl, "baseUrl");
    if (config.oauth) {
      assertSecureOrLocalHTTP(config.oauth.tokenUrl, "tokenUrl");
      this.getToken = (options) => this.fetchOAuthToken(config.oauth as ProducerOAuthConfig, options);
    } else if (config.getToken) {
      this.getToken = config.getToken;
    } else {
      throw new Error("custd: getToken or oauth config is required");
    }
    // The SDK's own identity is authoritative: a caller may add default
    // headers, but cannot accidentally drop the release Custd records.
    this.defaultHeaders = { ...(config.defaultHeaders ?? {}), "X-Custd-Sdk": SDK_IDENTITY };
    this.actingCompanySlug = config.actingCompanySlug?.trim() ?? "";
    this.retry = normalizeRetryOptions(config.retry);
    this.batch = config.batch;
    this.queueEnabled = config.queue?.enabled ?? config.batch != null;
    this.queueStorage = config.queue?.storage ?? new MemoryQueueStorage();
    this.maxQueueSize = config.queue?.maxQueueSize ?? 1000;
    this.flushOnOnline = config.queue?.flushOnOnline ?? true;
    this.compressionEnabled = config.compression?.enabled ?? true;
    this.compressionThresholdBytes = config.compression?.thresholdBytes ?? 1024;
    const request: ApiRequester = (method, path, body, options, headers) =>
      this.apiRequest(method, withActingCompany(this.actingCompanySlug, path), body, options, headers);
    const respond: ApiResponder = (method, path, body, options, headers) =>
      this.apiResponse(method, withActingCompany(this.actingCompanySlug, path), body, options, headers);
    this.admin = new AdminNamespace({
      request,
      respond,
      respondToImport: (method, path, body, options, headers) =>
        this.apiResponse(method, path, body, options, headers, [422]),
      requestRoot: (method, path, body, options, headers) => this.rootRequest(method, path, body, options, headers),
      downloadOffboarding: (path, options) => this.verifiedDownload(path, "offboarding download", options),
      downloadSubjectExport: (path, options) => this.verifiedDownload(path, "subject export download", options),
      downloadAuditExport: (path, options) => this.auditExportDownload(path, options),
    });
    this.provisioning = new ProvisioningNamespace(request);
    this.reporting = new ReportingNamespace(request, respond);
    this.storefronts = new StorefrontClient(request, this.actingCompanySlug);
    this.schemas = new SchemaNamespace(request);
    this.analytics = new AnalyticsEventClient(request);
    this.appHosting = new AppHostingClient(request);
    this.appNotifications = new AppNotificationsClient((method, path, body, options, headers) =>
      this.rootRequest(method, path, body, options, headers),
    );
    this.files = new AppFilesClient(request, respond, (...call) => this.publicResponse(...call));
    this.accounting = new AccountingClient(request);
    this.projectSecrets = new ProjectSecretsClient(request);
    this.support = new SupportClient((method, path, body, options, headers) =>
      this.send(`/api/v1${path}`, method, body, options, headers),
    );
    this.accountHelp = new AccountHelpClient(request);
    this.parsers = new ParserClient(request);
    this.measurement = new MeasurementClient(request);
    // These calls name no company in their query, so the acting company stays out of it.
    this.ingestOperations = new IngestOperationsClient(
      (method, path, body, options, headers) => this.apiRequest(method, path, body, options, headers),
      this.actingCompanySlug,
    );
    this.publicReads = new PublicReadClient(async (method, path, body, options, headers) =>
      responseJSON(await this.publicResponse(method, path, body, options, headers)),
    );
    this.app = new AppClient({
      config: {
        environmentId: config.environmentId,
        issuer: config.issuer,
        applicationAudience: config.applicationAudience,
        applicationNativeAudience: config.applicationNativeAudience,
        errorWriteKey: config.errorWriteKey,
      },
      files: this.files,
      notifications: this.appNotifications,
      authProjects: this.admin.authProjects,
      audit: this.admin.audit,
      usage: this.admin.usage,
      request,
      fetch: this.fetchImpl,
      checkApplicationAuthority: (req, options) => this.checkApplicationAuthority(req, options),
    });

    if (this.queueEnabled) {
      this.queue = this.queueStorage.load();
    }

    if (this.batch?.flushIntervalMs && this.batch.flushIntervalMs > 0) {
      this.batchTimer = setInterval(() => {
        void this.flush();
      }, this.batch.flushIntervalMs);
    }

    if (this.flushOnOnline && typeof window !== "undefined" && typeof window.addEventListener === "function") {
      this.onlineHandler = () => void this.flush();
      window.addEventListener("online", this.onlineHandler);
    }
    this.removeFlushTriggers = (config.queue?.flushTriggers ?? []).map((install) => install(() => this.flush()));
  }

  // fromProvisionedProducer builds an event-producing client directly from a
  // provisioned producer bundle, hiding the OAuth wiring.
  static fromProvisionedProducer(credentials: ProvisionedProducerCredentials): CustdClient {
    if (!credentials.clientSecret) {
      throw new Error("custd: provisioned producer bundle is missing the client secret");
    }
    return new CustdClient({
      baseUrl: credentials.baseUrl,
      oauth: {
        clientId: credentials.clientId,
        clientSecret: credentials.clientSecret,
        tokenUrl: credentials.tokenUrl,
        audience: credentials.audience,
        scopes: credentials.scopes,
      },
    });
  }

  static fromBrokerEnv(env: BrokerEnv, options: BrokerEnvClientOptions = {}): CustdClient {
    const baseUrl = options.baseUrl ?? brokerBaseUrl(env);
    return new CustdClient({
      ...options,
      baseUrl,
      oauth: {
        clientId: requireBrokerEnv(env, "CUSTD_PROVISIONING_CLIENT_ID", "PROVISIONING_CLIENT_ID"),
        clientSecret: requireBrokerEnv(env, "CUSTD_PROVISIONING_CLIENT_SECRET", "PROVISIONING_CLIENT_SECRET"),
        tokenUrl: requireBrokerEnv(env, "CUSTD_PROVISIONING_TOKEN_URL", "PROVISIONING_TOKEN_URL"),
        audience: brokerEnvValue(env, "CUSTD_PROVISIONING_AUDIENCE", "PROVISIONING_AUDIENCE"),
        scopes: options.scopes ?? ["admin", "producers.provision"],
      },
    });
  }

  /**
   * Builds an application server `CustdClient` from environment variables.
   * Throws an explicit error listing every missing required variable name.
   */
  static fromEnvironment(env?: BrokerEnv, options: AppEnvironmentClientOptions = {}): CustdClient {
    const source: BrokerEnv = env ?? (globalThis as { process?: { env?: BrokerEnv } }).process?.env ?? {};
    const read = (name: string): string => (source[name] ?? "").trim();

    const requiredNames = [
      "CUSTD_API_URL",
      "CUSTD_TOKEN_URL",
      "CUSTD_API_AUDIENCE",
      "CUSTD_APP_CLIENT_ID",
      "CUSTD_APP_CLIENT_SECRET",
      "CUSTD_ENVIRONMENT_ID",
    ] as const;
    const values = Object.fromEntries(requiredNames.map((name) => [name, read(name)])) as Record<
      (typeof requiredNames)[number],
      string
    >;
    const missing = requiredNames.filter((name) => values[name] === "");
    if (missing.length > 0) {
      throw new Error(`custd: missing required environment variables: ${missing.join(", ")}`);
    }

    const issuer = read("CUSTD_ISSUER") || undefined;
    if (issuer) {
      assertSecureOrLocalHTTP(issuer, "CUSTD_ISSUER");
    }

    return new CustdClient({
      ...options,
      baseUrl: values.CUSTD_API_URL,
      environmentId: values.CUSTD_ENVIRONMENT_ID,
      issuer,
      applicationAudience: read("CUSTD_APPLICATION_AUDIENCE") || undefined,
      applicationNativeAudience: read("CUSTD_APPLICATION_NATIVE_AUDIENCE") || undefined,
      errorWriteKey: read("CUSTD_ERROR_WRITE_KEY") || undefined,
      oauth: {
        clientId: values.CUSTD_APP_CLIENT_ID,
        clientSecret: values.CUSTD_APP_CLIENT_SECRET,
        tokenUrl: values.CUSTD_TOKEN_URL,
        audience: values.CUSTD_API_AUDIENCE,
        scopes: options.scopes,
      },
    });
  }

  /**
   * Checks live authority using only the supplied application access token.
   * Never mints or forwards the client's machine credential.
   */
  async checkApplicationAuthority(
    request: ApplicationAuthorityRequest,
    options?: RequestOptions,
  ): Promise<ApplicationAuthorityDecision> {
    const accessToken = request.accessToken.trim();
    if (!accessToken) {
      throw new Error("custd: application access token is required");
    }
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}/oauth/authority-check`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Custd-Sdk": SDK_IDENTITY,
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ accessToken }),
        signal: options?.signal,
        redirect: "manual",
      });
    } catch (error) {
      throw transportRequestError(error);
    }
    const parsed = (await this.readJSONResponse<unknown>(response, options)) as {
      authorized?: unknown;
      reason?: unknown;
    } | null;
    if (
      !parsed ||
      typeof parsed !== "object" ||
      typeof parsed.authorized !== "boolean" ||
      typeof parsed.reason !== "string"
    ) {
      throw new Error("custd: application authority decision requires authorized and reason");
    }
    return { authorized: parsed.authorized, reason: parsed.reason };
  }

  private async fetchOAuthToken(config: ProducerOAuthConfig, options?: RequestOptions): Promise<string> {
    const now = Date.now();
    if (this.oauthToken && this.oauthToken.expiresAtMs > now + 30_000) {
      return this.oauthToken.value;
    }

    const body = new URLSearchParams();
    body.set("grant_type", "client_credentials");
    if (config.audience) {
      body.set("audience", config.audience);
    }
    if (config.scopes && config.scopes.length > 0) {
      body.set("scope", config.scopes.join(" "));
    }

    let response: Response | undefined;
    try {
      response = await this.fetchImpl(config.tokenUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Authorization: basicAuthorization(config.clientId, config.clientSecret),
        },
        body,
        signal: options?.signal,
      });
      if (!response.ok) {
        const requestError = await responseRequestError(response, "oauth_unavailable");
        if (requestError.code !== "oauth_unavailable") {
          throw new CustdRequestError(
            requestError.status,
            "oauth_unavailable",
            requestError.retryability,
            requestError.nextAction,
            requestError.problem,
          );
        }
        throw requestError;
      }
      const token = (await response.json()) as { access_token?: unknown; expires_in?: number };
      if (typeof token?.access_token !== "string" || token.access_token.trim() === "") {
        throw new Error("custd: token response missing access_token");
      }
      this.oauthToken = {
        value: token.access_token,
        expiresAtMs: now + Math.max(0, token.expires_in ?? 300) * 1000,
      };
      return token.access_token;
    } catch (error) {
      if (error instanceof CustdRequestError) throw error;
      if (error instanceof Error && error.name === "AbortError") throw error;
      throw new CustdRequestError(
        response?.status ?? null,
        "oauth_unavailable",
        "bounded",
        { action: "retry", maxRetries: 1 },
        undefined,
        { cause: error },
      );
    }
  }

  async ingestEvent(event: EventEnvelope): Promise<Response> {
    const prepared = prepareEvent(event);
    validateEvent(prepared);
    return this.sendWithRetry(prepared);
  }

  async recordHttpEndpointTiming(input: HttpEndpointTimingInput): Promise<undefined | Response> {
    return this.track(createHttpEndpointTimingEvent(input));
  }

  async track(event: EventEnvelope): Promise<undefined | Response> {
    const prepared = prepareEvent(event);
    validateEvent(prepared);
    applyEnvironmentLabel(prepared, this.config.environment);
    if (!this.queueEnabled) {
      return this.sendWithRetry(prepared);
    }

    this.enqueue(prepared);
    if (this.batch) {
      const maxBatchSize = this.batch.maxBatchSize ?? 0;
      if (maxBatchSize > 0 && this.queue.length >= maxBatchSize) {
        await this.flush();
      }
    } else if (isOnline()) {
      await this.flush();
    }
    return undefined;
  }

  enqueue(event: EventEnvelope): void {
    if (!this.queueEnabled) {
      return;
    }

    if (this.queue.length >= this.maxQueueSize) {
      this.queue.shift();
    }

    this.queue.push(event);
    this.queueStorage.save(this.queue);
  }

  async flush(): Promise<void> {
    if (!this.queueEnabled || this.queue.length === 0) {
      return;
    }

    if (!isOnline()) {
      return;
    }

    const maxBatchSize = this.batch?.maxBatchSize ?? this.queue.length;
    const toSend = this.queue.splice(0, maxBatchSize);

    try {
      await this.sendBatchWithRetry(toSend);
    } catch (err) {
      this.queue = [...toSend, ...this.queue];
      this.queueStorage.save(this.queue);
      throw err;
    }

    this.queueStorage.save(this.queue);
  }

  close(): void {
    if (this.batchTimer) {
      clearInterval(this.batchTimer);
      this.batchTimer = null;
    }
    if (this.onlineHandler && typeof window !== "undefined" && typeof window.removeEventListener === "function") {
      window.removeEventListener("online", this.onlineHandler);
      this.onlineHandler = null;
    }
    for (const remove of this.removeFlushTriggers) {
      remove();
    }
    this.removeFlushTriggers = [];
  }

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
  async ingestRawLines(request: RawIngestRequest, options?: RequestOptions): Promise<RawIngestResult> {
    const parserUuid = assertRawParserUuid(request.parserUuid);
    const params = new URLSearchParams();
    if (request.target !== undefined) {
      assertRawSourceTarget(request.target);
      params.set("subClient", request.target.subClient);
      params.set("resource", request.target.resource);
    }
    const query = params.size > 0 ? `?${params.toString()}` : "";
    const token = await this.getToken(options);
    const headers: Record<string, string> = {
      ...this.defaultHeaders,
      "Content-Type": "text/plain; charset=utf-8",
      Authorization: `Bearer ${token}`,
      "X-Parser-UUID": parserUuid,
    };
    const operationKey = request.idempotencyKey;
    if (operationKey !== undefined && operationKey !== "") {
      headers["Idempotency-Key"] = operationKey;
    }
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}/api/v1/raw${query}`, {
        method: "POST",
        headers,
        body: request.content,
        signal: options?.signal,
      });
    } catch (error) {
      // A disconnect cannot prove whether the upload landed; offer no retry.
      throw new CustdRawAcceptanceUnknownError({ cause: error, operationKey });
    }
    if (!response.ok) {
      if (this.retry.retryOnStatuses.includes(response.status)) {
        throw new CustdRawAcceptanceUnknownError({ operationKey });
      }
      throw await problemError(response, `custd: raw ingest failed with status ${response.status}`);
    }
    let value: unknown;
    try {
      value = await response.json();
    } catch (error) {
      throw new CustdRawAcceptanceUnknownError({ cause: error, operationKey });
    }
    return validateRawIngestResult(value, operationKey);
  }

  private async sendWithRetry(event: EventEnvelope): Promise<Response> {
    return withRetry(this.retry, async () => {
      const token = await this.getToken();
      const response = await this.fetchImpl(`${this.baseUrl}/api/v1/events`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          ...this.defaultHeaders,
        },
        body: JSON.stringify(event),
      });

      if (!response.ok) {
        const retryable = this.retry.retryOnStatuses.includes(response.status);
        if (retryable) {
          throw new RetryableError(`custd: retryable status ${response.status}`);
        }
        throw await problemError(response, `custd: request failed with status ${response.status}`);
      }

      return response;
    });
  }

  private async sendBatchWithRetry(events: EventEnvelope[]): Promise<Response> {
    const json = JSON.stringify({ events });
    const { body, contentEncoding } = await this.encodeBatchBody(json);
    return withRetry(this.retry, async () => {
      const token = await this.getToken();
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...this.defaultHeaders,
      };
      if (contentEncoding) {
        headers["Content-Encoding"] = contentEncoding;
      }
      const response = await this.fetchImpl(`${this.baseUrl}/api/v1/events/batch`, {
        method: "POST",
        headers,
        body,
      });

      await this.assertBatchResponse(response);
      return response;
    });
  }

  // encodeBatchBody gzip-compresses the serialized batch body when compression
  // is enabled and the body meets the threshold. It falls back to the raw JSON
  // string (no Content-Encoding) when compression is disabled, below threshold,
  // or CompressionStream is unavailable in the runtime.
  private async encodeBatchBody(json: string): Promise<{ body: BodyInit; contentEncoding?: string }> {
    if (!this.compressionEnabled || json.length < this.compressionThresholdBytes) {
      return { body: json };
    }
    if (typeof CompressionStream === "undefined") {
      return { body: json };
    }
    const stream = new Blob([json]).stream().pipeThrough(new CompressionStream("gzip"));
    const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
    return { body: compressed, contentEncoding: "gzip" };
  }

  private async assertBatchResponse(response: Response): Promise<void> {
    if (!response.ok) {
      const retryable = this.retry.retryOnStatuses.includes(response.status);
      if (retryable) {
        throw new RetryableError(`custd: retryable status ${response.status}`);
      }
      throw await problemError(response, `custd: request failed with status ${response.status}`);
    }

    const text = await response.text();
    if (text === "") {
      return;
    }
    const body = JSON.parse(text) as EventBatchResponse;
    // Validate every per-event result, not just HTTP status: a 202 envelope can
    // still carry rejected events with their own non-2xx status and problem.
    const failed = (body.results ?? []).filter((r) => r.success === false);
    if (failed.length > 0) {
      throw new CustdProblemError(this.batchRejectionMessage(response.status, body.results, failed), undefined, failed);
    }
  }

  // Names the rejected events (uuid, status, reason) so a partial batch failure
  // is diagnosable without re-probing the API. The list is capped to keep the
  // message bounded.
  private batchRejectionMessage(status: number, results: EventResult[] | undefined, failed: EventResult[]): string {
    const maxList = 10;
    const parts = failed.slice(0, maxList).map((r) => {
      const reason = r.error?.detail || r.error?.title || "no error detail";
      return `${r.eventUuid ?? "unknown"} [status ${r.status ?? status}] ${reason}`;
    });
    if (failed.length > maxList) {
      parts.push(`+${failed.length - maxList} more`);
    }
    return `custd: batch rejected ${failed.length} of ${results?.length ?? failed.length} event(s): ${parts.join("; ")}`;
  }

  private async adminDownload(path: string, operation: string, options?: RequestOptions): Promise<Response> {
    const token = await this.getToken(options);
    const response = await this.fetchImpl(`${this.baseUrl}/api/v1${withActingCompany(this.actingCompanySlug, path)}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}`, ...this.defaultHeaders },
      signal: options?.signal,
    });
    if (!response.ok) {
      throw await problemError(response, `custd: ${operation} failed with status ${response.status}`);
    }
    return response;
  }

  private async verifiedDownload(
    path: string,
    operation: string,
    options?: RequestOptions,
  ): Promise<VerifiedDownloadStream> {
    return verifiedResponseDownloadStream(await this.adminDownload(path, operation, options), operation);
  }

  private async auditExportDownload(path: string, options?: RequestOptions): Promise<AdminAuditExportResponse> {
    return responseDownloadStream(await this.adminDownload(path, "audit export", options), "audit export");
  }

  private async apiRequest<T>(
    method: string,
    path: string,
    body?: unknown,
    options?: RequestOptions,
    headers?: Record<string, string>,
  ): Promise<T> {
    return this.readJSONResponse(await this.send(`/api/v1${path}`, method, body, options, headers), options);
  }

  // rootRequest calls paths relative to baseUrl without prefixing /api/v1 (e.g. /v1/app-notifications/*).
  private async rootRequest<T>(
    method: string,
    path: string,
    body?: unknown,
    options?: RequestOptions,
    headers?: Record<string, string>,
  ): Promise<T> {
    return this.readJSONResponse(await this.send(path, method, body, options, headers), options);
  }

  private async readJSONResponse<T>(response: Response, options?: RequestOptions): Promise<T> {
    const requestId = response.headers.get(REQUEST_ID_HEADER) ?? "";
    if (options?.metadata) options.metadata.requestId = requestId;

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      let errorCode = "";
      let flatRequestId = "";
      let detail = "";
      let safeNextAction = "";
      let workflowEnvelope = false;
      if (text.length > 0) {
        try {
          const parsed = JSON.parse(text) as {
            error?: string;
            code?: string;
            message?: string;
            detail?: string;
            title?: string;
            safeNextAction?: string;
            safe_next_action?: string;
            requestId?: string;
          };
          errorCode = parsed.code || "";
          flatRequestId = parsed.requestId || "";
          detail = parsed.detail || parsed.error || parsed.message || parsed.title || "";
          safeNextAction = parsed.safeNextAction || parsed.safe_next_action || "";
          workflowEnvelope = typeof parsed.error === "string" && (errorCode.length > 0 || safeNextAction.length > 0);
        } catch {
          detail = text.slice(0, 200);
        }
      }
      let message =
        detail.length > 0
          ? `custd: ${detail} (status ${response.status})`
          : `custd: request failed with status ${response.status}`;
      if (errorCode.length > 0) {
        message = `${message} [error=${errorCode}]`;
      }
      if (safeNextAction.length > 0) {
        message = `${message} [safeNextAction=${safeNextAction}]`;
      }
      if (workflowEnvelope) {
        throw new AdminWorkflowError(response.status, detail, errorCode, safeNextAction, requestId || flatRequestId);
      }
      throw await responseRequestError(response, errorCode || "request_failed", message, text);
    }
    return responseJSON(response);
  }

  /** Sends one call with the client's credential and returns whatever the server answered. */
  private async send(
    path: string,
    method: string,
    body?: unknown,
    options?: RequestOptions,
    headers?: Record<string, string>,
  ): Promise<Response> {
    const token = await this.getToken(options);
    try {
      return await this.fetchImpl(`${this.baseUrl}${path}`, {
        method,
        headers: {
          ...requestContentType(body),
          Authorization: `Bearer ${token}`,
          ...this.defaultHeaders,
          ...headers,
          ...(options?.idempotencyKey ? { "Idempotency-Key": options.idempotencyKey } : {}),
          ...(options?.owningUserUuid ? { "X-Custd-Owning-User-UUID": options.owningUserUuid } : {}),
        },
        body: requestBody(body),
        signal: options?.signal,
      });
    } catch (error) {
      throw transportRequestError(error);
    }
  }

  /** Sends one call and returns its accepted response, a 304, or a status the caller reads itself. */
  private async apiResponse(
    method: string,
    path: string,
    body?: unknown,
    options?: RequestOptions,
    headers?: Record<string, string>,
    readByCaller: readonly number[] = [],
  ): Promise<Response> {
    const response = await this.send(`/api/v1${path}`, method, body, options, headers);
    if (options?.metadata) options.metadata.requestId = response.headers.get(REQUEST_ID_HEADER) ?? "";
    if (!response.ok && ![304, ...readByCaller].includes(response.status)) {
      throw await responseRequestError(response, "request_failed");
    }
    return response;
  }

  /** Sends one call that carries none of the client's own credentials or headers. */
  private async publicResponse(
    method: string,
    path: string,
    body?: unknown,
    options?: RequestOptions,
    headers?: Record<string, string>,
  ): Promise<Response> {
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}/api/v1${path}`, {
        method,
        headers: {
          ...(body === undefined ? {} : requestContentType(body)),
          ...headers,
          "X-Custd-Sdk": SDK_IDENTITY,
        },
        body: requestBody(body),
        signal: options?.signal,
      });
    } catch (error) {
      throw transportRequestError(error);
    }
    if (options?.metadata) options.metadata.requestId = response.headers.get(REQUEST_ID_HEADER) ?? "";
    if (!response.ok) throw await responseRequestError(response, "request_failed");
    return response;
  }

  /**
   * Opens a data-space owner's AI settings session from a handoff, on the broker's hub server.
   * hubOrigin is the broker's registered hub origin; the session never sends this client's credential.
   */
  redeemSiteAIOwnerHandoff(
    handoff: SiteAIOwnerHandoff,
    hubOrigin: string,
    options?: RequestOptions,
  ): Promise<SiteAIOwnerSession> {
    const failure = (response: Response) => responseRequestError(response, "request_failed");
    return redeemSiteAIOwnerHandoff({ fetch: this.fetchImpl, failure }, handoff, hubOrigin, options);
  }
}

async function responseJSON<T>(response: Response): Promise<T> {
  return (response.status === 204 ? undefined : await response.json()) as T;
}

// A byte body is a file upload sent as raw bytes, a form is a multipart upload whose boundary fetch
// sets, and every other body is JSON.
function requestContentType(body: unknown): Record<string, string> {
  if (body instanceof FormData) return {};
  return { "Content-Type": body instanceof Uint8Array ? "application/octet-stream" : "application/json" };
}

function requestBody(body: unknown): BodyInit | undefined {
  if (body === undefined) return undefined;
  if (body instanceof FormData) return body;
  if (body instanceof Uint8Array) return Uint8Array.from(body);
  return JSON.stringify(body);
}

class SchemaNamespace extends SchemaCalls {
  async sendTestEvent(event: EventEnvelope): Promise<SendTestEventResponse> {
    const prepared = prepareEvent(event);
    validateEvent(prepared);
    const response = await this.request<SendTestEventResponse>("POST", "/events", prepared);
    if (!response.success || response.eventUuid !== prepared.eventUuid) {
      throw new Error("custd: test event was not accepted by ingest");
    }
    return response;
  }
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

class AdminNamespace {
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

  constructor({
    request,
    respond,
    respondToImport,
    requestRoot,
    downloadOffboarding,
    downloadSubjectExport,
    downloadAuditExport,
  }: AdminTransport) {
    this.dataLabels = new DataLabelAdminClient(request);
    this.dataScopes = new DataScopeAdminClient(request);
    this.tenants = new AdminTenantNamespace(request);
    this.lifecycle = new BackendLifecycleClient(request, downloadOffboarding);
    this.clientSetup = new ClientSetupClient(request);
    this.oauthClients = new AdminOAuthClientNamespace(request);
    this.sites = new AdminSiteNamespace(request);
    this.siteDomains = new SiteDomainAdminClient(request);
    this.siteInsights = new SiteInsightsAdminClient(request);
    this.schemas = new AdminSchemaNamespace(request);
    this.measurement = new AdminMeasurementNamespace(request);
    this.predictions = new PredictionAdminClient(request);
    this.privacy = new AdminPrivacyNamespace(request);
    this.retention = new RetentionClient(request);
    this.storageAlerts = new AdminStorageAlertsNamespace(request);
    this.audit = new AdminAuditNamespace(request, downloadAuditExport);
    this.offboarding = new OffboardingClient(request, downloadOffboarding);
    this.reportingPacks = new AdminReportingPacksNamespace(request);
    this.tenantStorage = new TenantStorageClient(request);
    this.subjectExports = new SubjectExportClient(request, downloadSubjectExport);
    this.privacyErasures = new PrivacyErasureClient(request);
    this.timePlans = new TimePlanAdminClient(request);
    this.usage = new UsageAdminClient(request);
    this.authProjects = new AuthProjectAdminClient(request, respond);
    this.workflowTimings = new WorkflowTimingAdminClient(request);
    this.users = new AdminUserAdminClient(request);
    this.uncertaintyModels = new UncertaintyModelAdminClient(request);
    this.companyRoles = new CompanyRoleAdminClient(request);
    this.superusers = new SuperuserAdminClient(request);
    this.impersonation = new ImpersonationAdminClient(request);
    this.system = new SystemAdminClient(request);
    this.environmentPolicy = new EnvironmentPolicyAdminClient(request);
    this.machineAccess = new MachineAccessAdminClient(request);
    this.rls = new RlsAdminClient(request);
    this.oauthClientAdmissions = new OAuthClientAdmissionAdminClient(request);
    this.sdkUsage = new SdkUsageAdminClient(request);
    this.ingestClaims = new IngestClaimAdminClient(request);
    this.accountingEvidence = new AccountingEvidenceAdminClient(request);
    this.webhooks = new NotificationWebhookAdminClient(request);
    this.notificationDestinations = new NotificationDestinationAdminClient(request);
    this.emailRelay = new EmailRelayAdminClient(request);
    this.mcpApprovals = new McpApprovalAdminClient(request);
    this.campaignEmail = new CampaignEmailAdminClient(request, respond, respondToImport, requestRoot);
    this.eventTypes = new EventTypeAdminClient(request);
    this.errorIssues = new ErrorIssueAdminClient(request, respond);
    this.managedAudit = new ManagedAuditAdminClient(request);
    this.protectedDomains = new ProtectedDomainAdminClient(request);
    this.protectedDomainSync = new ProtectedDomainSyncClient(request, respond);
    this.domains = new CompanyDomainAdminClient(request);
    this.domainReleases = new DomainReleaseAdminClient(request);
  }
}

class ProvisioningNamespace {
  readonly dataSpaces: ProvisioningDataSpaceNamespace;
  readonly producers: ProvisioningProducerNamespace;
  readonly reservations: ProvisioningReservationsNamespace;

  constructor(request: ApiRequester) {
    this.dataSpaces = new ProvisioningDataSpaceNamespace(request);
    this.producers = new ProvisioningProducerNamespace(request);
    this.reservations = new ProvisioningReservationsNamespace(request);
  }
}

export type PrepareEventMode = "producer" | "browser-cookieless";

export type PrepareEventOptions = {
  mode?: PrepareEventMode;
};

// redactedProvisionedProducer returns the display-safe view of a provisioned
// producer bundle, omitting the client secret so it is safe for dashboards.
export function redactedProvisionedProducer(
  credentials: ProvisionedProducerCredentials,
): RedactedProvisionedProducerCredentials {
  const { clientSecret: _clientSecret, ...rest } = credentials;
  return rest;
}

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

export function createDogfoodEvent(input: DogfoodEventInput): EventEnvelope {
  const missing: string[] = [];
  if (!input.eventTypeSlug) missing.push("eventTypeSlug");
  if (!input.schemaVersion) missing.push("schemaVersion");
  if (!input.sourceSystem) missing.push("sourceSystem");
  if (!input.sourceCompany) missing.push("sourceCompany");
  if (!input.environment) missing.push("environment");
  if (missing.length > 0) {
    throw new Error(`custd: missing dogfood fields: ${missing.join(", ")}`);
  }

  const sanitized = sanitizeDogfoodPayload(input.payload ?? {});
  if (input.strictPayloadKeys && sanitized.droppedKeys.length > 0) {
    throw new Error(`custd: dropped dogfood payload keys: ${sanitized.droppedKeys.join(", ")}`);
  }
  const payload = sanitized.payload;
  payload.sourceSystem = input.sourceSystem;
  payload.sourceCompany = input.sourceCompany;
  payload.environment = input.environment;
  payload.schemaVersion = input.schemaVersion;
  if (input.correlationId) {
    payload.correlationId = input.correlationId;
  }

  return prepareEvent({
    eventTypeSlug: input.eventTypeSlug,
    schemaVersion: input.schemaVersion,
    timestamp: new Date().toISOString(),
    companySlug: input.companySlug,
    context: { device: { type: "server" } },
    payload,
  });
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

const RAW_PARSER_UUID_PATTERN = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

// assertRawParserUuid rejects a missing or malformed parser UUID before a
// request is sent. It is a cheap shape check; the backend still verifies the
// parser exists and is enabled.
function assertRawParserUuid(value: string): string {
  if (typeof value !== "string" || !RAW_PARSER_UUID_PATTERN.test(value)) {
    throw new RangeError("custd: raw ingest requires a parser UUID");
  }
  return value;
}

// assertRawSourceTarget rejects a partial or malformed target before a request
// is sent. Both codes must be present and well-formed; the backend remains the
// authority on whether they are registered.
function assertRawSourceTarget(target: RawSourceTarget): void {
  if (
    typeof target.subClient !== "string" ||
    typeof target.resource !== "string" ||
    !validDataScopeCode(target.subClient) ||
    !validDataScopeCode(target.resource)
  ) {
    throw new RangeError("custd: raw source target requires subClient and resource as a pair of valid codes");
  }
}

// validateRawIngestResult requires an actual object carrying a boolean success
// and non-negative integer processed and failed. A missing field, a null, a
// wrong type, or a negative count is rejected rather than defaulted or coerced.
// Legitimate partial counts are returned unchanged.
function validateRawIngestResult(value: unknown, operationKey?: RawRequestIdempotencyKey): RawIngestResult {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new CustdRawAcceptanceUnknownError({ operationKey });
  }
  const record = value as Record<string, unknown>;
  if (typeof record.success !== "boolean") {
    throw new CustdRawAcceptanceUnknownError({ operationKey });
  }
  return {
    success: record.success,
    processed: requireNonNegativeInteger(record.processed, operationKey),
    failed: requireNonNegativeInteger(record.failed, operationKey),
  };
}

function requireNonNegativeInteger(value: unknown, operationKey?: RawRequestIdempotencyKey): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new CustdRawAcceptanceUnknownError({ operationKey });
  }
  return value;
}

export class RetryableError extends Error {}

const REQUEST_ID_HEADER = "x-request-id";

function transportRequestError(error: unknown): Error {
  if (error instanceof Error && error.name === "AbortError") return error;
  return new CustdRequestError(
    null,
    "transport_unavailable",
    "bounded",
    { action: "retry", maxRetries: 1 },
    undefined,
    { cause: error },
  );
}

async function responseRequestError(
  response: Response,
  fallbackCode: string,
  fallbackMessage?: string,
  responseText?: string,
): Promise<CustdRequestError> {
  const text =
    responseText ??
    (await response
      .clone()
      .text()
      .catch(() => ""));
  let problem: ProblemDetails | undefined;
  try {
    const parsed = JSON.parse(text) as ProblemDetails;
    if (parsed && typeof parsed === "object" && parsed.status === response.status) problem = parsed;
  } catch {
    problem = undefined;
  }
  const retryability =
    problem?.retryability ?? (response.status === 429 || response.status >= 500 ? "bounded" : "none");
  const nextAction =
    problem?.nextAction ??
    (retryability === "bounded" ? { action: "retry" as const, maxRetries: 1 } : { action: "none" as const });
  const code = problem?.code || fallbackCode;
  const requestId = response.headers.get(REQUEST_ID_HEADER) || problem?.traceId || "";
  const requestError = new CustdRequestError(response.status, code, retryability, nextAction, problem, {
    requestId,
  });
  if (fallbackMessage) requestError.message = fallbackMessage;
  return requestError;
}

// CustdProblemError carries the decoded RFC 9457 problem document (when the
// server sent one) and, for batch sends, the failed per-event results so a
// caller can inspect every rejection without re-probing the API.
export class CustdProblemError extends Error {
  readonly problem?: ProblemDetails;
  readonly failures: EventResult[];

  constructor(message: string, problem?: ProblemDetails, failures: EventResult[] = []) {
    super(message);
    this.name = "CustdProblemError";
    this.problem = problem;
    this.failures = failures;
  }
}

// problemError decodes an RFC 9457 problem document from an error response and
// wraps it in a CustdProblemError. When the body is missing or unparseable it
// falls back to the supplied status-only message so callers still get an error.
async function problemError(response: Response, fallbackMessage: string): Promise<CustdProblemError> {
  const text = await response.text().catch(() => "");
  if (text === "") {
    return new CustdProblemError(fallbackMessage);
  }
  let problem: ProblemDetails;
  try {
    problem = JSON.parse(text) as ProblemDetails;
  } catch {
    return new CustdProblemError(fallbackMessage);
  }
  const message = problem.detail || problem.title || fallbackMessage;
  return new CustdProblemError(`custd: ${message}`, problem);
}

const dogfoodProtectedPayloadFields = new Set([
  "sourcesystem",
  "sourcecompany",
  "environment",
  "schemaversion",
  "correlationid",
]);

const dogfoodForbiddenPayloadFields = new Set([
  "apikey",
  "authorization",
  "password",
  "rawapiresponse",
  "token",
  "signedurl",
  "rawprompt",
  "oauthcode",
  "devicesecret",
  "providercredential",
]);

function sanitizeDogfoodPayload(
  payload: Record<string, unknown>,
  prefix = "",
): { payload: Record<string, unknown>; droppedKeys: string[] } {
  const cleaned: Record<string, unknown> = {};
  const droppedKeys: string[] = [];
  for (const [key, value] of Object.entries(payload)) {
    if (!dogfoodPayloadFieldAllowed(key)) {
      droppedKeys.push(`${prefix}${key}`);
      continue;
    }
    if (value != null && typeof value === "object" && !Array.isArray(value)) {
      const nested = sanitizeDogfoodPayload(value as Record<string, unknown>, `${prefix}${key}.`);
      cleaned[key] = nested.payload;
      droppedKeys.push(...nested.droppedKeys);
    } else {
      cleaned[key] = value;
    }
  }
  return { payload: cleaned, droppedKeys };
}

function dogfoodPayloadFieldAllowed(key: string): boolean {
  const normalized = key.toLowerCase().replace(/_/g, "");
  return !dogfoodProtectedPayloadFields.has(normalized) && !dogfoodForbiddenPayloadFields.has(normalized);
}

function brokerBaseUrl(env: BrokerEnv): string {
  const explicit = brokerEnvValue(env, "CUSTD_BASE_URL", "CUSTD_API_BASE_URL");
  if (explicit) {
    return normalizeCustdBaseUrl(explicit);
  }
  const endpoint = brokerEnvValue(
    env,
    "CUSTD_PROVISIONING_ENDPOINT",
    "PROVISIONING_ENDPOINT",
    "CUSTD_TENANT_ADMIN_ENDPOINT",
    "TENANT_ADMIN_ENDPOINT",
  );
  if (!endpoint) {
    throw new Error("custd: broker env missing CUSTD_BASE_URL or CUSTD_PROVISIONING_ENDPOINT");
  }
  return normalizeCustdBaseUrl(endpoint);
}

function normalizeCustdBaseUrl(rawUrl: string): string {
  const url = new URL(rawUrl);
  const suffixes = [
    "/api/v1/managed-audit/provision",
    "/api/v1/producer-provisioning",
    "/api/v1/admin/tenants",
    "/api/v1",
  ];
  for (const suffix of suffixes) {
    if (url.pathname.endsWith(suffix)) {
      url.pathname = url.pathname.slice(0, -suffix.length) || "/";
      break;
    }
  }
  url.search = "";
  url.hash = "";
  return url.toString().replace(/\/$/, "");
}

function requireBrokerEnv(env: BrokerEnv, ...keys: string[]): string {
  const value = brokerEnvValue(env, ...keys);
  if (!value) {
    throw new Error(`custd: broker env missing ${keys[0]}`);
  }
  return value;
}

function brokerEnvValue(env: BrokerEnv, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = env[key];
    if (typeof value === "string" && value.trim() !== "") {
      return value;
    }
  }
  return undefined;
}

function assertSecureOrLocalHTTP(rawUrl: string, field: string): void {
  const parsed = new URL(rawUrl);
  if (parsed.protocol === "https:") {
    return;
  }
  if (parsed.protocol === "http:" && isLocalHostname(parsed.hostname)) {
    return;
  }
  throw new Error(`custd: ${field} must use https unless it targets localhost`);
}

export function normalizeRetryOptions(options?: RetryOptions): Required<RetryOptions> {
  return {
    maxAttempts: options?.maxAttempts ?? 3,
    baseDelayMs: options?.baseDelayMs ?? 200,
    maxDelayMs: options?.maxDelayMs ?? 2000,
    jitter: options?.jitter ?? 0.2,
    retryOnStatuses: options?.retryOnStatuses ?? [408, 429, 500, 502, 503, 504],
  };
}

export async function withRetry<T>(options: Required<RetryOptions>, op: () => Promise<T>): Promise<T> {
  let attempt = 0;
  for (;;) {
    attempt++;
    try {
      return await op();
    } catch (err) {
      const retryable = err instanceof RetryableError || err instanceof TypeError;
      if (!retryable || attempt >= options.maxAttempts) {
        throw err;
      }
      const delay = backoffDelay(options, attempt);
      await sleep(delay);
    }
  }
}

function backoffDelay(options: Required<RetryOptions>, attempt: number): number {
  const exp = options.baseDelayMs * 2 ** (attempt - 1);
  const capped = Math.min(exp, options.maxDelayMs);
  const jitter = capped * options.jitter * (Math.random() * 2 - 1);
  return Math.max(0, capped + jitter);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isOnline(): boolean {
  if (typeof navigator === "undefined") {
    return true;
  }
  if (typeof navigator.onLine !== "boolean") {
    return true;
  }
  return navigator.onLine;
}

/** Opaque per-event identity, including runtimes without Web Crypto. Not an authentication token. */
export function createEventId(): string {
  return randomUUID();
}

function randomUUID(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
    (Number(c) ^ ((Math.random() * 16) >> (Number(c) / 4))).toString(16),
  );
}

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
export {
  DOMAIN_CHECK_UNAVAILABLE_CODE,
  DOMAIN_PROTECTED_CODE,
  PROTECTED_DOMAIN_EXCEPTION_NOT_FOUND_CODE,
  PROTECTED_DOMAIN_NAME_INVALID_CODE,
  PROTECTED_DOMAIN_NOT_FOUND_CODE,
  PROTECTED_DOMAIN_RANKING_CODE,
} from "./admin-protected-domains-constants.js";
export * from "./app-account.js";
export { MAX_IDEMPOTENCY_LOOKUP_KEYS } from "./app-files-checks.js";
export {
  APP_HOSTING_PROBLEM_CODES,
  type AppHostingProblemCode,
} from "./app-hosting-checks.js";
export {
  BROWSER_CAPTURE_MECHANISMS,
  type BrowserCaptureMechanism,
  type CaptureExceptionRequest,
  type CaptureMessageRequest,
  createErrorCaptureClientFromEnv,
  createErrorCaptureConfigFromEnv,
  createErrorCaptureEvent,
  ErrorCaptureClient,
  type ErrorCaptureConfig,
  type ErrorCaptureEnvOptions,
  type ErrorCaptureEvent,
  type ErrorCaptureEventConfig,
  type ErrorCaptureResult,
  type ErrorFrame,
  hashUserKey,
  installBrowserErrorCapture,
  installNativeErrorCapture,
  installNativeUnhandledRejectionCapture,
  type NativeErrorHandler,
  type NativeErrorSource,
  type NativeRejectionTracker,
} from "./error-capture.js";
export * from "./generated.js";
export * from "./ingest-operations.js";
export * from "./measurement.js";
export {
  buildAllowlistedMobileErrorPayload,
  type CaptureStartupErrorOptions,
  extractMobileErrorFrames,
  type InstallReactNativeErrorCaptureOptions,
  installReactNativeErrorCapture,
  MobileErrorCaptureClient,
  type MobileErrorCaptureConfig,
  type MobileErrorCaptureResult,
  type ReactNativeErrorCaptureHandle,
  type ReactNativeErrorUtils,
  type ReactNativeRejectionTarget,
} from "./mobile-error-capture.js";
export * from "./oauth-purposes.js";
export * from "./public-reads-constants.js";
export {
  type ResourceUsageReading,
  resourceUsageDelayMs,
  resourceUsageIntervalMs,
  type WatchResourceUsageOptions,
  watchResourceUsage,
} from "./resource-usage.js";

export { SiteAIOwnerSession, type SiteAIOwnerTransport } from "./site-ai-owner.js";
export * from "./site-monitor-reports.js";
