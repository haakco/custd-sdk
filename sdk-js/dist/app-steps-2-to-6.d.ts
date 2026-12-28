import type { AppPlan, AppPlanListResponse, CommitCSVImportRequest, CommitResult, CreateCSVImportRequest, CreatedKeyResponse, CreateKeyRequest, EntitlementCheckRequest, EntitlementCheckResponse, FeatureFlag, FeatureFlagListResponse, GetProcessingCsvImportQuery, ImportDetail, ImportSummary, IndexSearchDocumentsRequest, IndexSearchDocumentsResponse, KeyListResponse, ListPDFTemplatesResponse, OrgFeatureFlagsResponse, OrgInvitationCreated, OrgInvitationCreateRequest, OrgMemberListResponse, OrgMemberRolesResponse, OrgMemberRolesUpdateRequest, OrgPlanView, PatchCSVRowsRequest, PrincipalOrganisationsResponse, PublishPDFTemplateRequest, QueryResult, RenderPDFRequest, RenderPDFResponse, SearchQueryRequest, TemplateRecord, UndoResult, UpdateCSVMappingRequest, UpsertFeatureFlagRequest, UpsertOrgPlanRequest, UpsertPlanRequest, VerifyKeyResponse } from "./admin-auth-project-calls.js";
import type { AuthProjectAdminClient, ProcessingCsvExportRequest, ProcessingCsvExportResult } from "./admin-auth-projects.js";
import type { AppNotificationsClient, CreateWebhookRequest, CreateWebhookResponse, DurableJob, EmitWebhookRequest, EmitWebhookResponse, EnqueueJobRequest, InboxResponse, ListDeliveriesResponse, ListDurableJobsQuery, ListJobsResponse, ListRecipientInboxQuery, ListWebhooksResponse, MarkAllReadRequest, MarkAllReadResult, MarkReadResult, NotificationPreferences, NotifyRequest, NotifyResult, RotateSigningSecretRequest, SigningSecretResponse, UpdatePreferencesRequest, UpdateWebhookRequest, UpdateWebhookResponse, WebhookDelivery } from "./app-notifications.js";
import type { RequestOptions } from "./request.js";
export declare class AppTeamsClient {
    private readonly environmentId;
    private readonly authProjects;
    constructor(environmentId: string, authProjects: AuthProjectAdminClient);
    listMembers(organisationId: string, options?: RequestOptions): Promise<OrgMemberListResponse>;
    createInvitation(organisationId: string, body: OrgInvitationCreateRequest, options?: RequestOptions): Promise<OrgInvitationCreated>;
    /** actorSubject is the signed-in person withdrawing it: Custd refuses a server that names nobody. */
    revokeInvitation(organisationId: string, invitationId: string, actorSubject: string, options?: RequestOptions): Promise<void>;
    updateMemberRoles(organisationId: string, membershipId: string, body: OrgMemberRolesUpdateRequest, options?: RequestOptions): Promise<OrgMemberRolesResponse>;
    /** actorSubject is the signed-in person removing them: Custd refuses a server that names nobody. */
    removeMember(organisationId: string, membershipId: string, actorSubject: string, options?: RequestOptions): Promise<void>;
    listPrincipalOrganisations(subject: string, options?: RequestOptions): Promise<PrincipalOrganisationsResponse>;
}
export declare class AppApiKeysClient {
    private readonly environmentId;
    private readonly authProjects;
    constructor(environmentId: string, authProjects: AuthProjectAdminClient);
    create(organisationId: string, body: CreateKeyRequest, options?: RequestOptions): Promise<CreatedKeyResponse>;
    list(organisationId: string, options?: RequestOptions): Promise<KeyListResponse>;
    /** actorSubject is the signed-in person revoking it: Custd refuses a server that names nobody. */
    revoke(organisationId: string, keyId: string, actorSubject: string, options?: RequestOptions): Promise<void>;
    verify(rawKey: string, options?: RequestOptions): Promise<VerifyKeyResponse>;
}
export declare class AppEntitlementsClient {
    private readonly environmentId;
    private readonly authProjects;
    private readonly nowMs;
    private readonly cache;
    constructor(environmentId: string, authProjects: AuthProjectAdminClient, nowMs?: () => number);
    listPlans(options?: RequestOptions): Promise<AppPlanListResponse>;
    upsertPlan(planKey: string, body: UpsertPlanRequest, options?: RequestOptions): Promise<AppPlan>;
    deletePlan(planKey: string, options?: RequestOptions): Promise<void>;
    getOrgPlan(organisationId: string, options?: RequestOptions): Promise<OrgPlanView>;
    upsertOrgPlan(organisationId: string, body: UpsertOrgPlanRequest, options?: RequestOptions): Promise<OrgPlanView>;
    check(organisationId: string, body: EntitlementCheckRequest, options?: RequestOptions): Promise<EntitlementCheckResponse>;
    /**
     * Cached entitlement check honoring `cacheTtlSeconds`.
     * On non-429 4xx HTTP errors (for example 401/403 revoked keys), never serves cache and throws immediately.
     * On transient availability failures (network errors, timeouts, HTTP 429 or 5xx), returns a previously
     * cached allow with `reason: "stale_cache_unavailable"`. Without one it throws: an expired denial says nothing
     * about now. The cache holds at most 10,000 decisions.
     */
    checkCached(organisationId: string, body: EntitlementCheckRequest, options?: RequestOptions): Promise<EntitlementCheckResponse>;
    /** Makes room by dropping expired decisions, then the oldest one. */
    private remember;
    /** Cached boolean check for a single feature key using `checkCached`. */
    may(organisationId: string, feature: string, options?: RequestOptions): Promise<boolean>;
    clearCache(): void;
}
export declare class AppFeatureFlagsClient {
    private readonly environmentId;
    private readonly authProjects;
    constructor(environmentId: string, authProjects: AuthProjectAdminClient);
    list(options?: RequestOptions): Promise<FeatureFlagListResponse>;
    upsert(flagKey: string, body: UpsertFeatureFlagRequest, options?: RequestOptions): Promise<FeatureFlag>;
    delete(flagKey: string, options?: RequestOptions): Promise<void>;
    listForOrg(organisationId: string, options?: RequestOptions): Promise<OrgFeatureFlagsResponse>;
    isEnabled(organisationId: string, flagKey: string, defaultValue?: boolean, options?: RequestOptions): Promise<boolean>;
}
export declare class AppInboxClient {
    private readonly environmentId;
    private readonly notifications;
    constructor(environmentId: string, notifications: AppNotificationsClient);
    notify(body: NotifyRequest, options?: RequestOptions): Promise<NotifyResult>;
    list(recipientSubject: string, query?: ListRecipientInboxQuery, options?: RequestOptions): Promise<InboxResponse>;
    markRead(recipientSubject: string, notificationId: string, options?: RequestOptions): Promise<MarkReadResult>;
    markAllRead(recipientSubject: string, body?: MarkAllReadRequest, organisationId?: string, options?: RequestOptions): Promise<MarkAllReadResult>;
    getPreferences(recipientSubject: string, options?: RequestOptions): Promise<NotificationPreferences>;
    updatePreferences(recipientSubject: string, body: UpdatePreferencesRequest, options?: RequestOptions): Promise<NotificationPreferences>;
}
export declare class AppWebhooksClient {
    private readonly environmentId;
    private readonly notifications;
    constructor(environmentId: string, notifications: AppNotificationsClient);
    create(organisationId: string, body: CreateWebhookRequest, options?: RequestOptions): Promise<CreateWebhookResponse>;
    list(organisationId: string, options?: RequestOptions): Promise<ListWebhooksResponse>;
    update(organisationId: string, webhookId: string, body: UpdateWebhookRequest, options?: RequestOptions): Promise<UpdateWebhookResponse>;
    delete(organisationId: string, webhookId: string, options?: RequestOptions): Promise<void>;
    emit(organisationId: string, body: EmitWebhookRequest, options?: RequestOptions): Promise<EmitWebhookResponse>;
    listDeliveries(organisationId: string, webhookId: string, limit?: number, options?: RequestOptions): Promise<ListDeliveriesResponse>;
    replayDelivery(organisationId: string, deliveryId: string, options?: RequestOptions): Promise<WebhookDelivery>;
}
/** Codes on a durable job call Custd refuses with 409. */
export declare const DURABLE_JOB_PROBLEM_CODES: {
    /** An idempotency key already used in this environment for a job with other details. */
    readonly idempotencyConflict: "durable_job_idempotency_conflict";
    /** A retry of a job that does not need attention. */
    readonly notRetryable: "durable_job_not_retryable";
    /** A cancel of a job that is running or completed. */
    readonly notCancellable: "durable_job_not_cancellable";
    /** A rotation within 24 hours of the last one, without force or revokePrevious. */
    readonly signingSecretRotationInProgress: "signing_secret_rotation_in_progress";
};
export type DurableJobProblemCode = (typeof DURABLE_JOB_PROBLEM_CODES)[keyof typeof DURABLE_JOB_PROBLEM_CODES];
export declare class AppJobsClient {
    private readonly environmentId;
    private readonly notifications;
    constructor(environmentId: string, notifications: AppNotificationsClient);
    enqueue(body: EnqueueJobRequest, options?: RequestOptions): Promise<DurableJob>;
    list(query?: ListDurableJobsQuery, options?: RequestOptions): Promise<ListJobsResponse>;
    get(jobId: string, options?: RequestOptions): Promise<DurableJob>;
    cancel(jobId: string, options?: RequestOptions): Promise<DurableJob>;
    retry(jobId: string, options?: RequestOptions): Promise<DurableJob>;
    /** The secret that signs X-Custd-Job-Signature. Keep it on your server. */
    signingSecret(options?: RequestOptions): Promise<SigningSecretResponse>;
    /**
     * Replaces the signing secret. The old one keeps signing X-Custd-Job-Signature-Previous for 24
     * hours, and rotating again in that time is refused (409) unless `force` or `revokePrevious` is set.
     */
    rotateSigningSecret(body?: RotateSigningSecretRequest, options?: RequestOptions): Promise<SigningSecretResponse>;
}
export declare class AppSearchClient {
    private readonly environmentId;
    private readonly authProjects;
    constructor(environmentId: string, authProjects: AuthProjectAdminClient);
    indexDocuments(organisationId: string, body: IndexSearchDocumentsRequest, options?: RequestOptions): Promise<IndexSearchDocumentsResponse>;
    deleteDocument(organisationId: string, docId: string, options?: RequestOptions): Promise<void>;
    query(organisationId: string, body: SearchQueryRequest, options?: RequestOptions): Promise<QueryResult>;
}
export declare class AppImportsClient {
    private readonly environmentId;
    private readonly authProjects;
    constructor(environmentId: string, authProjects: AuthProjectAdminClient);
    create(organisationId: string, body: CreateCSVImportRequest, options?: RequestOptions): Promise<ImportDetail>;
    get(organisationId: string, importId: string, query?: GetProcessingCsvImportQuery, options?: RequestOptions): Promise<ImportDetail>;
    updateMapping(organisationId: string, importId: string, body: UpdateCSVMappingRequest, options?: RequestOptions): Promise<ImportSummary>;
    patchRows(organisationId: string, importId: string, body: PatchCSVRowsRequest, options?: RequestOptions): Promise<ImportSummary>;
    commit(organisationId: string, importId: string, body?: CommitCSVImportRequest, options?: RequestOptions): Promise<CommitResult>;
    undo(organisationId: string, importId: string, options?: RequestOptions): Promise<UndoResult>;
    exportCsv(organisationId: string, body: ProcessingCsvExportRequest, options?: RequestOptions): Promise<ProcessingCsvExportResult>;
}
export declare class AppPdfClient {
    private readonly environmentId;
    private readonly authProjects;
    constructor(environmentId: string, authProjects: AuthProjectAdminClient);
    publishTemplate(body: PublishPDFTemplateRequest, options?: RequestOptions): Promise<TemplateRecord>;
    listTemplates(templateKey?: string, options?: RequestOptions): Promise<ListPDFTemplatesResponse>;
    render(body: RenderPDFRequest, options?: RequestOptions): Promise<RenderPDFResponse>;
}
