//! Typed client for the Custd API.
//!
//! - [`CustdClient`] calls the signed-in measurement routes with a bearer access token.
//! - [`CustdClient`] also manages a Site's public status page by domain UUID.
//! - [`CustdClient`] also manages a Site's domains: verification, findings, uptime, page tools,
//!   search, keywords, reports, analytics and AI settings (the `/api/v1/site-domains` routes).
//! - [`CustdClient`] also administers hosted applications, auth projects (environments, domains,
//!   directories, principals, invitations and releases), producers, data spaces, tenant storage
//!   locations and Sites. Hosted applications are under `/api/v1/admin/apps`.
//! - [`CustdClient`] built with an application member's access token reads and writes that
//!   member's own profile (`/api/v1/app/profile`).
//! - [`CustdClient`] also runs measurement predictions, decisions and project changes, time plans,
//!   workflow timings, uncertainty models and reporting packs (Admin API), and the tenant's
//!   reporting, event queries, measurement reads and prepared-data receipts (Analytics API).
//! - [`CustdClient`] also reads the tenant's telemetry (traces, logs, service dependencies, route
//!   health and incidents) and the signed-in company's own help tickets with Custd.
//! - [`CustdClient`] also administers the platform and the tenant: tenants, users and roles,
//!   company roles and superusers, OAuth clients and admissions, impersonation, jobs and scheduled
//!   tasks, row-level security, storage and usage, audit and accounting, privacy, retention,
//!   offboarding, subject exports, data labels and scopes, event types and schemas, campaign
//!   email, the email relay, notifications, error issues and the tenant manifest.
//! - [`CustdClient`] also sends events and raw lines, manages event schemas and parsers, and runs
//!   the ingest operations: monitoring, diagnostics and generated-data cleanup plans and jobs.
//! - [`SiteCollector`] collects events and captures errors with a Site's public write key.
//! - [`capture_mobile_error`] reports a mobile app's pre-sign-in error with a Site's mobile key.
//! - [`get_site_config`], [`read_shared_site_report`], [`read_app_host_discovery`],
//!   [`read_public_status_page`] and the other public routes take no bearer token.
//! - [`submit_site_heartbeat`], [`submit_private_uptime`] and [`get_private_uptime_work`] report for
//!   one site monitor with its own write token.
//! - [`redeem_site_ai_owner_handoff`] opens a [`SiteAIOwnerSession`] in which a data-space owner
//!   changes their tenant's AI settings.
//! - [`CustdClient`] also manages a project environment's server-side app hosting: its declaration,
//!   deploys, removal, status, logs and resources, and the Custd GitHub App connection.
//! - [`CustdClient`] also declares and runs a project environment's durable workflows and app reviews;
//!   [`WorkflowHandler`] answers the signed calls Custd makes to your app for them.
//! - [`read_hosted_app_discovery`] reads a hosted app's `/.well-known/custd.json`.
//! - [`BrowserLogin`] signs in to a hosted application with a configured loopback callback.
//! - [`DeviceLogin`] signs a person in with the RFC 8628 device flow, the same way `custdctl` does.
//! - [`NativeSignIn`] runs the whole native session for a hosted app's desktop or CLI client:
//!   discovery, browser or device sign-in, keychain storage, refresh and sign-out.
//! - The `tracing-capture` feature's `tracing_capture::Tracer` sends an application's slow and failed
//!   requests, with their queries, to Custd.
//!
//! Every call is blocking. Every request reports this release in `X-Custd-Sdk`.

#[cfg(any(feature = "admin", feature = "app"))]
mod admin_apps;
#[cfg(feature = "admin")]
mod admin_downloads;
#[cfg(feature = "admin")]
mod admin_users;
mod api;
mod api_path;
#[cfg(feature = "app")]
mod app;
#[cfg(feature = "app")]
mod app_account_entry;
#[cfg(feature = "app")]
mod app_alerts;
#[cfg(feature = "app")]
mod app_files;
#[cfg(feature = "app-hosting")]
mod app_hosting;
#[cfg(feature = "app")]
mod app_item_runs;
#[cfg(feature = "app")]
mod app_models;
#[cfg(feature = "app")]
mod app_plans;
#[cfg(feature = "app")]
mod app_processing;
#[cfg(feature = "app")]
mod app_profile_contacts;
#[cfg(feature = "app")]
mod app_profile_photo;
#[cfg(feature = "app")]
mod app_realtime;
#[cfg(feature = "app")]
mod app_steps_2_to_6;
#[cfg(feature = "app")]
mod app_story;
#[cfg(feature = "app")]
mod app_user_gateway;
#[cfg(feature = "app")]
mod application_token_verifier;
#[cfg(any(feature = "admin", feature = "app"))]
mod audit_export;
#[cfg(feature = "auth-projects")]
mod auth_domains;
#[cfg(feature = "auth-projects")]
mod auth_project_deletion;
#[cfg(feature = "auth-projects")]
mod auth_project_uploads;
#[cfg(feature = "auth-projects")]
mod auth_takeover;
mod browser_login;
#[cfg(feature = "campaign-email")]
mod campaign_email;
#[cfg(any(feature = "app-hosting", feature = "measurement"))]
mod checks;
mod client;
#[cfg(feature = "auth-projects")]
mod company_domains;
mod custd_signature;
mod device;
mod discovery;
#[cfg(feature = "auth-projects")]
mod domain_releases;
mod error;
#[cfg(feature = "error-issues")]
mod error_issues;
#[cfg(feature = "ingest")]
mod error_resend;
#[cfg(feature = "ingest")]
mod http_endpoint_timing;
#[cfg(feature = "ingest")]
mod ingest;
#[cfg(feature = "admin")]
mod machine_access;
#[cfg(feature = "native-sign-in")]
mod native_sign_in;
#[cfg(feature = "admin")]
mod oauth_purposes;
#[cfg(feature = "app")]
mod org_db_router;
#[cfg(feature = "auth-projects")]
mod protected_domains;
#[cfg(feature = "realtime")]
mod realtime;
#[cfg(any(feature = "app-hosting", feature = "telemetry"))]
mod resource_usage;
#[cfg(any(
    feature = "app-hosting",
    feature = "ingest",
    feature = "realtime",
    feature = "telemetry",
    feature = "testing"
))]
mod rfc3339;
#[cfg(feature = "sites")]
mod site_ai_owner;
#[cfg(feature = "ingest")]
mod site_collector;
#[cfg(feature = "sites")]
mod site_monitor_reports;
#[cfg(feature = "sites")]
mod site_status_page;
#[cfg(feature = "commerce")]
mod storefront;
#[cfg(feature = "support")]
mod support_desk;
#[cfg(feature = "support")]
mod support_sorting;
#[cfg(feature = "testing")]
pub mod testing;
#[cfg(feature = "testing")]
mod testing_steps_2_to_6;
#[cfg(feature = "tracing-capture")]
pub mod tracing_capture;
mod transport;
mod uploads;
mod visitor_address;
mod wire;
#[cfg(feature = "workflows")]
mod workflow_handler;

pub use api::*;
#[cfg(feature = "app")]
pub use app::{
    APP_ITEM_KIND_LINK_COLLECTION, APP_ITEM_KIND_MEASUREMENT_PROJECT,
    APP_ITEM_KIND_UNCERTAINTY_MODEL, AppAuditClient, AppClient, AppFilesClient, AppItem,
    AppItemCreate, AppItemCreated, AppItemLink, AppItemLinkRotated, AppItemList, AppItemRead,
    AppItemSummary, AppLinkCollection, AppLinkCollectionEntry, AppMeasurementProjectCreate,
    AppNotificationsClient, AppProcessingClient, AppReadOptions, AppRealtimeClient, AppUsageClient,
    ApplicationAuthorityDecision, ApplicationAuthorityRequest,
};
#[cfg(feature = "app")]
pub use app_alerts::{
    APP_ALERT_DESTINATION_SLACK, APP_ALERT_DESTINATION_WEBHOOK, APP_ALERT_EMAIL_CHECK_UNAVAILABLE,
    APP_ALERT_LIMIT, APP_ALERT_NO_VERIFIED_EMAIL, APP_ALERT_RULE_DEADLINE_PROBABILITY_BELOW,
    APP_ALERT_RULE_ESTIMATE_STALE, APP_ALERT_RULE_FORECAST_MOVED_INSIDE_TARGET,
    APP_ALERT_RULE_TARGET_REACHED, AppAlertDelivery, AppAlertDeliveryList, AppAlertRule,
    AppAlertRuleSpec, AppAlertSettings, AppAlertSubscription, AppAlertWebhook,
    AppAlertWebhookCreated,
};
#[cfg(feature = "app-hosting")]
pub use app_hosting::{
    APP_HOSTING_BUCKET_NOT_DECLARED_CODE, APP_HOSTING_BUCKET_OBJECT_NOT_FOUND_CODE,
    APP_HOSTING_BUCKET_OPERATION_REFUSED_CODE, APP_HOSTING_BUCKET_RESTORE_NOT_CONFIRMED_CODE,
    APP_HOSTING_CONFIRM_REQUIRED_CODE, APP_HOSTING_DATABASE_EXPORT_NOT_FOUND_CODE,
    APP_HOSTING_DATABASE_EXPORT_REFUSED_CODE, APP_HOSTING_DATABASE_RESTORE_NOT_CONFIRMED_CODE,
    APP_HOSTING_DATABASE_RESTORE_NOT_FOUND_CODE, APP_HOSTING_DATABASE_RESTORE_REFUSED_CODE,
    APP_HOSTING_ENVIRONMENT_LIMIT_REACHED_CODE, APP_HOSTING_HOSTING_CONFLICT_CODE,
    APP_HOSTING_INVALID_BUCKET_RESTORE_REQUEST_CODE, APP_HOSTING_INVALID_BUCKET_VERSION_QUERY_CODE,
    APP_HOSTING_INVALID_LIMIT_CODE, APP_HOSTING_INVALID_LOG_HISTORY_RANGE_CODE,
    APP_HOSTING_INVALID_SCHEDULE_KEY_CODE, APP_HOSTING_INVALID_SCHEDULE_RUN_CODE,
    APP_HOSTING_INVALID_USAGE_RANGE_CODE, APP_HOSTING_INVALID_USAGE_SPEED_CODE,
    APP_HOSTING_LOG_HISTORY_RANGE_TOO_LONG_CODE, APP_HOSTING_LOG_HISTORY_TOO_OLD_CODE,
    APP_HOSTING_NO_DATABASE_CODE, APP_HOSTING_NOT_PER_ORG_DATABASE_CODE,
    APP_HOSTING_NOT_PROVISIONED_CODE, APP_HOSTING_ORG_DB_NOT_READY_CODE,
    APP_HOSTING_REMOVAL_NOT_CONFIRMED_CODE, AppHostingEnvironment,
};
#[cfg(feature = "app")]
pub use app_models::{AppModelRun, AppModelRunRequest, AppUncertaintyModel};
#[cfg(feature = "app")]
pub use app_plans::{
    APP_ITEM_KIND_PLAN, AppForecastInterval, AppItemPlan, AppPlanForecast, AppPlanPart,
    AppPlanPartForecast, AppPlanPartUpdate, AppPlanProgressBand, AppPlanProgressPoint,
    AppPlanUpdate,
};
#[cfg(feature = "app")]
pub use app_story::{
    AppForecastStory, AppForecastStoryDelivery, AppForecastStoryEstimate,
    AppForecastStoryObservation, AppForecastStoryPercentiles, AppForecastStoryPresentation,
    AppForecastStoryProvenance, AppForecastStorySnapshot, AppForecastStoryTarget,
    AppForecastStoryTrust,
};
#[cfg(feature = "app")]
pub use app_user_gateway::{
    APP_USER_GATEWAY_MAX_BODY_BYTES, APP_USER_GATEWAY_PREFIX, AppUserGateway,
    AppUserGatewayImports, AppUserGatewayRequest, AppUserGatewayResponse, AppUserImportCommitted,
    AppUserImportField, AppUserImportResult, AppUserImportUndone, AppUserImportedRow,
};
#[cfg(feature = "app")]
pub use application_token_verifier::{
    ApplicationPrincipal, ApplicationTokenError, ApplicationTokenVerifier,
    ApplicationTokenVerifierConfig,
};
pub use browser_login::BrowserLogin;
pub use client::{
    ClientCredentials, Conditional, CustdClient, CustdEnvironment, ENV_CUSTD_API_AUDIENCE,
    ENV_CUSTD_API_URL, ENV_CUSTD_APP_CLIENT_ID, ENV_CUSTD_APP_CLIENT_SECRET,
    ENV_CUSTD_APPLICATION_AUDIENCE, ENV_CUSTD_APPLICATION_NATIVE_AUDIENCE,
    ENV_CUSTD_ENVIRONMENT_ID, ENV_CUSTD_ERROR_WRITE_KEY, ENV_CUSTD_ISSUER, ENV_CUSTD_TOKEN_URL,
    ResponseMetadata, record_metadata,
};
#[cfg(feature = "auth-projects")]
pub use company_domains::{
    COMPANY_DOMAIN_NAME_INVALID_CODE, COMPANY_DOMAIN_NOT_FOUND_CODE,
    COMPANY_DOMAIN_PLATFORM_NAME_CODE, COMPANY_DOMAIN_PROOF_METHOD_DNS,
    COMPANY_DOMAIN_PROOF_METHOD_OPERATOR, COMPANY_DOMAIN_PUBLIC_SUFFIX_CODE,
    COMPANY_DOMAIN_SCOPE_DOMAIN, COMPANY_DOMAIN_SCOPE_INVALID_CODE, COMPANY_DOMAIN_SCOPE_NAME,
    COMPANY_DOMAIN_STATE_PROVEN, COMPANY_DOMAIN_STATE_UNPROVEN, DOMAIN_PROOF_MISSING_CODE,
    DOMAIN_TAKEOVER_REFUSED_CODE, TAKEOVER_REFUSAL_OPERATOR_PROVEN,
    TAKEOVER_REFUSAL_RECORD_PUBLISHED, TAKEOVER_REFUSAL_RESOLVER_UNAVAILABLE,
};
pub use custd_signature::{
    CUSTD_JOB_SIGNATURE_HEADER, CUSTD_JOB_SIGNATURE_PREVIOUS_HEADER,
    CUSTD_NOTIFICATION_SIGNATURE_HEADER, CUSTD_NOTIFICATION_TIMESTAMP_HEADER,
    CUSTD_WEBHOOK_SIGNATURE_HEADER, CUSTD_WORKFLOW_SIGNATURE_HEADER,
    CUSTD_WORKFLOW_SIGNATURE_PREVIOUS_HEADER, DEFAULT_SIGNATURE_TOLERANCE,
    verify_custd_notification_signature, verify_custd_notification_signature_at,
    verify_custd_signature, verify_custd_signature_at, verify_custd_signature_with_previous,
    verify_custd_signature_with_previous_at,
};
pub use device::{
    DeviceInstructions, DeviceLogin, DeviceLoginError, DeviceRefreshError, DeviceToken,
    device_user_code_groups,
};
pub use discovery::{HOSTED_APP_DISCOVERY_PATH, read_hosted_app_discovery};
pub use error::{ApiError, Error, UnsupportedFakeRoute};
#[cfg(feature = "ingest")]
pub use http_endpoint_timing::{
    HTTP_ENDPOINT_TIMING_EVENT_TYPE_SLUG, HTTP_ENDPOINT_TIMING_MAX_OCCURRED_AT_LENGTH,
    HTTP_ENDPOINT_TIMING_MAX_ROUTE_LENGTH, HTTP_ENDPOINT_TIMING_MAX_SERVICE_LENGTH,
    HTTP_ENDPOINT_TIMING_SCHEMA_VERSION, HttpEndpointTimingInput, HttpEndpointTimingMethod,
    HttpEndpointTimingPayload, HttpEndpointTimingStatusClass, sanitize_endpoint_timing_route,
    status_class_from_code,
};
#[cfg(feature = "native-sign-in")]
pub use native_sign_in::{
    KeyringTokenStore, MemoryTokenStore, NativeSignIn, NativeSignInOptions, StoredTokens,
    TokenStore, TokenStoreLock,
};
#[cfg(feature = "app")]
pub use org_db_router::{
    DEFAULT_HOSTING_DATABASE_CREDENTIALS_DIR, DEFAULT_ORG_DB_IDLE_TTL,
    DEFAULT_ORG_DB_REFRESH_INTERVAL, ENV_HOSTING_DATABASE_CREDENTIALS_DIR,
    ORG_DATABASE_SCHEMA_VERSION, OrgDBClock, OrgDBError, OrgDBRouter, OrgDBRouterConfig,
    OrgDatabaseCredential, OrgDatabaseMeta, OrgKeyMapper, read_org_database_meta,
    validate_org_database_key,
};
#[cfg(feature = "native-sign-in")]
pub use transport::TrustedRoot;
pub use visitor_address::{
    CUSTD_TRUSTED_PROXY_CIDRS_ENV, CUSTD_VISITOR_ADDRESS_HEADER, CUSTD_VISITOR_PUBLIC_KEY_ENV,
    forwarded_visitor_address, verify_custd_visitor_address, verify_custd_visitor_address_at,
};

#[cfg(any(feature = "admin", feature = "app"))]
pub use admin_apps::{
    APP_AUDIT_REPLAY_CHANGED_CODE, APP_SERVER_CREDENTIAL_LIMIT_CODE, APP_USAGE_METER_LIMIT_CODE,
};
#[cfg(feature = "admin")]
pub use admin_downloads::{OffboardingDownload, SubjectExportDownload};
#[cfg(feature = "admin")]
pub use admin_users::TenantRole;
#[cfg(feature = "app")]
pub use app_account_entry::{AppAccountEntry, AppAccountEntryRequest};
#[cfg(feature = "app")]
pub use app_files::{
    AppFileDownload, AppFileIdempotencyLookupRequest, AppFileReplaceOptions, AppFileUploadOptions,
    BULK_IMPORT_DEFAULT_CONCURRENCY, BULK_IMPORT_MAX_LOOKUP_KEYS, BulkImportFailure,
    BulkImportItem, BulkImportOptions, BulkImportResult,
};
#[cfg(feature = "app")]
pub use app_item_runs::{
    AppAlertUnsubscribeRequest, AppItemMeasurement, AppItemMeasurementPage, AppItemRun,
    AppItemRunPage, AppItemSettingsRequest, AppModelCalculateRequest, AppModelCalculateResult,
    AppModelInputOverride, AppModelVersionRequest,
};
#[cfg(feature = "app")]
pub use app_processing::{
    ProcessingCsvExportRequest, ProcessingCsvExportResult, ProcessingMergeResult,
    ProcessingMergeStats, ProcessingMergeStrategy, three_way_merge,
};
#[cfg(feature = "app")]
pub use app_profile_contacts::{
    CONTACT_POINT_KIND_EMAIL, CONTACT_POINT_KIND_PHONE, ConfirmContactVerificationRequest,
    ContactPointList, ContactVerificationChallengeResponse,
};
#[cfg(feature = "app")]
pub use app_realtime::{
    APP_REALTIME_PUBLISH_DEFAULT_TIMEOUT, AppRealtimeChange, AppRealtimeGrant,
    AppRealtimeGrantRequest, AppRealtimeLimits, AppRealtimePublishBatch, AppRealtimePublishResult,
    AppRealtimeState, AppRealtimeStatus, AppRealtimeWindowCounts,
};
#[cfg(feature = "app")]
pub use app_steps_2_to_6::{
    AppApiKeysClient, AppEntitlementsClient, AppFeatureFlagsClient, AppImportsClient,
    AppInboxClient, AppJobsClient, AppPdfClient, AppSearchClient, AppTeamsClient,
    AppWebhooksClient, DURABLE_JOB_IDEMPOTENCY_CONFLICT_CODE, DURABLE_JOB_NOT_CANCELLABLE_CODE,
    DURABLE_JOB_NOT_RETRYABLE_CODE, SIGNING_SECRET_ROTATION_IN_PROGRESS_CODE,
};
#[cfg(any(feature = "admin", feature = "app"))]
pub use audit_export::AuditEventExport;
#[cfg(feature = "auth-projects")]
pub use auth_domains::{
    AUTH_DOMAIN_BUSY_CODE, AUTH_DOMAIN_CONFLICT_CODE, AUTH_DOMAIN_IMAGE_OVERRIDE_ACTIVE_CODE,
    AUTH_DOMAIN_IMAGE_OVERRIDE_INVALID_CODE, AUTH_DOMAIN_IMAGE_OVERRIDE_NOT_FOUND_CODE,
    AUTH_DOMAIN_IMAGE_OVERRIDE_SPENT_CODE, AUTH_DOMAIN_LIMIT_REACHED_CODE,
    AUTH_DOMAIN_NOT_BOUND_CODE, AUTH_DOMAIN_PAUSED_CODE, AUTH_DOMAIN_RETIRED_CODE,
    AUTH_DOMAIN_RETIRING_CODE, AUTH_DOMAIN_SET_UP_TOO_OFTEN_CODE,
    AUTH_DOMAIN_SLOT_UNINSTALLED_CODE, AUTH_DOMAIN_UNAVAILABLE_CODE, AUTH_DOMAIN_UNVERIFIED_CODE,
};
#[cfg(feature = "auth-projects")]
pub use auth_project_deletion::{
    ENVIRONMENT_HOLDS_DIRECTORY_STORE_CODE, LINKED_SITE_CHANGED_CODE, LOGIN_ADDRESS_HELD_CODE,
    PROJECT_HOLDS_DIRECTORY_STORE_CODE,
};
#[cfg(feature = "auth-projects")]
pub use auth_project_uploads::ClientReleaseFileTarget;
#[cfg(feature = "auth-projects")]
pub use auth_takeover::parse_principal_import_csv;
#[cfg(feature = "campaign-email")]
pub use campaign_email::{
    CampaignContactCsvExport, CampaignContactCsvImport, CampaignContactCsvImportError,
    CampaignContactCsvRefusal, CampaignMessageArchiveExport,
};
#[cfg(feature = "auth-projects")]
pub use domain_releases::{
    DOMAIN_HOLDERS_UNAVAILABLE_CODE, DOMAIN_HOLDING_IN_USE_DNS_POINTS_HERE,
    DOMAIN_HOLDING_IN_USE_MAIL_ROUTES_HERE, DOMAIN_HOLDING_IN_USE_PEOPLE_SIGN_IN,
    DOMAIN_HOLDING_IN_USE_RESOLVER_UNAVAILABLE, DOMAIN_HOLDING_STATE_HELD,
    DOMAIN_HOLDING_STATE_RELEASED, DOMAIN_HOLDING_STATE_RELEASING, DOMAIN_HOLDING_SURFACE_APP,
    DOMAIN_HOLDING_SURFACE_COMPANY_DOMAIN, DOMAIN_HOLDING_SURFACE_REPLY_EMAIL,
    DOMAIN_HOLDING_SURFACE_SIGN_IN, DOMAIN_IN_USE_CODE, DOMAIN_NOT_HELD_CODE,
    DOMAIN_RELEASE_REASON_REQUIRED_CODE, DOMAIN_RELEASE_UNAVAILABLE_CODE,
    DOMAIN_ROUTE_UNKNOWN_CODE,
};
#[cfg(feature = "error-issues")]
pub use error_issues::ErrorIssueExportDownload;
#[cfg(feature = "ingest")]
pub use ingest::{DeviceContext, EventContext, PageContext, RawIngestRequest, RawSourceTarget};
#[cfg(feature = "admin")]
pub use machine_access::{
    MACHINE_ACCESS_ALLOWED, MACHINE_ACCESS_AREA_DESTRUCTIVE_JOBS,
    MACHINE_ACCESS_AREA_INGEST_SCHEMAS, MACHINE_ACCESS_AREA_PRIVACY_ERASURE,
    MACHINE_ACCESS_AREA_PROVISIONING_CREDENTIALS, MACHINE_ACCESS_AREA_REPORTING,
    MACHINE_ACCESS_AREA_SITES, MACHINE_ACCESS_AREA_USAGE_BILLING, MACHINE_ACCESS_AREA_USERS_ACCESS,
    MACHINE_ACCESS_BLOCKED, MACHINE_ACCESS_BLOCKED_CODE, MACHINE_ACCESS_DECIDED_BY_COMPANY,
    MACHINE_ACCESS_DECIDED_BY_MACHINE, MACHINE_ACCESS_DECIDED_BY_SUPPORT_AUTOMATION,
    MACHINE_ACCESS_INHERIT, MACHINE_ACCESS_UNAVAILABLE_CODE,
};
#[cfg(feature = "admin")]
pub use oauth_purposes::{
    OAUTH_PURPOSE_PROTECTED_DOMAINS, OAUTH_PURPOSE_SITE_INSIGHTS, OAUTH_PURPOSE_TELEMETRY,
};
#[cfg(feature = "auth-projects")]
pub use protected_domains::{
    DOMAIN_CHECK_UNAVAILABLE_CODE, DOMAIN_PROTECTED_CODE,
    PROTECTED_DOMAIN_EXCEPTION_NOT_FOUND_CODE, PROTECTED_DOMAIN_NAME_INVALID_CODE,
    PROTECTED_DOMAIN_NOT_FOUND_CODE, PROTECTED_DOMAIN_RANKING_CODE,
    PROTECTED_DOMAIN_SOURCE_OPERATOR, PROTECTED_DOMAIN_SOURCE_RANKING,
};
#[cfg(feature = "realtime")]
pub use realtime::{
    APP_REALTIME_PATH, ChannelChange, RealtimeChannelConfig, RealtimeChannelState,
    RealtimeChannelSubscriber, app_realtime_url,
};
#[cfg(any(feature = "app-hosting", feature = "telemetry"))]
pub use resource_usage::{
    ResourceUsageReading, ResourceUsageStopper, ResourceUsageWatch, watch_resource_usage,
};
#[cfg(feature = "sites")]
pub use site_ai_owner::{SiteAIOwnerSession, redeem_site_ai_owner_handoff};
#[cfg(feature = "ingest")]
pub use site_collector::{
    ErrorCaptureEvent, ErrorCaptureFrame, ErrorCaptureMode, SiteCollector, hash_user_key,
    scrub_error_message,
};
#[cfg(feature = "sites")]
pub use site_monitor_reports::{
    SiteMonitorDestination, get_private_uptime_work, submit_private_uptime, submit_site_heartbeat,
};
#[cfg(feature = "support")]
pub use support_desk::{
    AddSupportMailboxSourceRequest, AddSupportMessageRequest, AddSupportStaffNoteRequest,
    AssignSupportTicketRequest, ConnectSupportDeskEnvironmentRequest, CreateSupportDeskRequest,
    CreateSupportDeskResponse, CreateSupportDownloadLinkInput, CreateSupportMailboxRequest,
    CreateSupportTicketLinkRequest, LinkSupportTicketAccountRequest,
    ListSupportDeskEnvironmentsResponse, ListSupportDesksResponse, ListSupportMailboxesResponse,
    ListSupportMessagesResponse, ListSupportQueueOptions, ListSupportQueueResponse,
    ListSupportRequestersResponse, ListSupportStaffResponse, ListSupportTicketsOptions,
    MarkSupportTicketReadRequest, MoveSupportTicketMailboxRequest, OpenHeldSupportMailResponse,
    OpenSupportStaffTicketRequest, OpenSupportTicketRequest, ReplySupportStaffTicketRequest,
    ResolveSupportTicketRequest, SUPPORT_CODE_DIFFERENT_CUSTOMER, SUPPORT_CODE_FILE_TOO_LARGE,
    SUPPORT_CODE_FILE_TYPE_REFUSED, SUPPORT_CODE_FILES_TOO_LARGE,
    SUPPORT_CODE_HOLDS_MERGED_TICKETS, SUPPORT_CODE_KEY_REUSED, SUPPORT_CODE_NOT_ENABLED,
    SUPPORT_CODE_NOT_FOUND, SUPPORT_CODE_REPLY_ALREADY_SENT, SUPPORT_CODE_SAVED_REPLY_TITLE_TAKEN,
    SUPPORT_CODE_TAG_NAME_TAKEN, SUPPORT_CODE_TICKET_CHANGED, SUPPORT_CODE_TICKET_CLOSED,
    SUPPORT_CODE_TICKET_MERGED, SUPPORT_CODE_TICKET_NOT_WAITING, SUPPORT_CODE_TOO_MANY_MESSAGES,
    SUPPORT_CODE_TOO_MANY_OPEN_TICKETS, SUPPORT_CODE_TOO_MANY_SAVED_REPLIES,
    SUPPORT_CODE_TOO_MANY_TAGS, SUPPORT_CODE_UNAVAILABLE, SaveSupportDraftRequest,
    ScheduleSupportStaffReplyRequest, SendSupportSourceTestRequest, SupportAccount,
    SupportActiveWriter, SupportActor, SupportActorUser, SupportAttachment, SupportDelivery,
    SupportDesk, SupportDeskEnvironment, SupportDeskSettings, SupportDeskStatus, SupportDeskUsage,
    SupportDownloadLink, SupportDownloadedAttachment, SupportEnvironmentClient,
    SupportEnvironmentNoticeStaff, SupportErasureSummary, SupportError, SupportExport,
    SupportExportCounts, SupportExportManifest, SupportFairUseCaps, SupportHeldMailFailure,
    SupportHeldReason, SupportMailbox, SupportMailboxSource, SupportPublicMessage,
    SupportPublicTicketDetail, SupportQueueLiveGrant, SupportQueueSummary, SupportReplyRules,
    SupportRequester, SupportRequesterSummary, SupportResult, SupportScheduledReply,
    SupportSourceTestResponse, SupportStaffDraft, SupportStaffMember, SupportStaffMessage,
    SupportStaffQueueItem, SupportStaffTicket, SupportStaffTicketDetail, SupportStaffTicketEvent,
    SupportTicketEmailStaff, SupportTicketEmailStaffMember, SupportTicketLink, SupportTicketViewer,
    UpdateSupportDeskSettingsInput, UpdateSupportMailboxRequest, support_actor_from_sign_in_token,
};
#[cfg(feature = "support")]
pub use support_sorting::{
    ChangeSupportTicketTagsRequest, ListSupportSavedRepliesResponse, ListSupportTagsResponse,
    MergeSupportTicketRequest, RenameSupportTagRequest, SetSupportTicketPriorityRequest,
    SnoozeSupportTicketRequest, SupportDeskTag, SupportSavedReply, SupportSavedReplyRequest,
    SupportTag, SupportTicketRef, SupportTicketTagsResponse,
};
pub use uploads::{ImageFile, ReportExportDownload};

/// This SDK's released version, taken from `Cargo.toml` (which `scripts/bump-version.sh` moves).
pub const VERSION: &str = env!("CARGO_PKG_VERSION");

/// The `X-Custd-Sdk` value every request carries.
pub const SDK_IDENTITY: &str = concat!("rust/", env!("CARGO_PKG_VERSION"));

/// The result of a request, or the error that stopped it.
pub type Result<T> = std::result::Result<T, Error>;
#[cfg(feature = "workflows")]
pub use workflow_handler::{
    MemoryWorkflowResultStore, ReviewDecisionCall, ReviewDecisionFunction, WORKFLOW_MAX_BODY_BYTES,
    WorkflowError, WorkflowErrorFunction, WorkflowHandler, WorkflowHandlerConfig, WorkflowProgress,
    WorkflowRefusal, WorkflowRequest, WorkflowResponse, WorkflowResultStore, WorkflowStepAnswer,
    WorkflowStepCall, WorkflowStepFunction, WorkflowStepRepeat,
};
