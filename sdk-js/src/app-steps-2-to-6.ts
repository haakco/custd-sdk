import type {
  AppPlan,
  AppPlanListResponse,
  CommitCSVImportRequest,
  CommitResult,
  CreateCSVImportRequest,
  CreatedKeyResponse,
  CreateKeyRequest,
  EntitlementCheckRequest,
  EntitlementCheckResponse,
  FeatureFlag,
  FeatureFlagListResponse,
  GetProcessingCsvImportQuery,
  ImportDetail,
  ImportSummary,
  IndexSearchDocumentsRequest,
  IndexSearchDocumentsResponse,
  KeyListResponse,
  ListPDFTemplatesResponse,
  OrgFeatureFlagsResponse,
  OrgInvitationCreated,
  OrgInvitationCreateRequest,
  OrgMemberListResponse,
  OrgMemberRolesResponse,
  OrgMemberRolesUpdateRequest,
  OrgPlanView,
  PatchCSVRowsRequest,
  PrincipalOrganisationsResponse,
  PublishPDFTemplateRequest,
  QueryResult,
  RenderPDFRequest,
  RenderPDFResponse,
  SearchQueryRequest,
  TemplateRecord,
  UndoResult,
  UpdateCSVMappingRequest,
  UpsertFeatureFlagRequest,
  UpsertOrgPlanRequest,
  UpsertPlanRequest,
  VerifyKeyResponse,
} from "./admin-auth-project-calls.js";
import type {
  AuthProjectAdminClient,
  ProcessingCsvExportRequest,
  ProcessingCsvExportResult,
} from "./admin-auth-projects.js";
import type {
  AppNotificationsClient,
  CreateWebhookRequest,
  CreateWebhookResponse,
  DurableJob,
  EmitWebhookRequest,
  EmitWebhookResponse,
  EnqueueJobRequest,
  InboxResponse,
  ListDeliveriesResponse,
  ListDurableJobsQuery,
  ListJobsResponse,
  ListRecipientInboxQuery,
  ListWebhooksResponse,
  MarkAllReadRequest,
  MarkAllReadResult,
  MarkReadResult,
  NotificationPreferences,
  NotifyRequest,
  NotifyResult,
  RotateSigningSecretRequest,
  SigningSecretResponse,
  UpdatePreferencesRequest,
  UpdateWebhookRequest,
  UpdateWebhookResponse,
  WebhookDelivery,
} from "./app-notifications.js";
import type { RequestOptions } from "./request.js";

function requireEnv(environmentId: string, op: string): string {
  const envId = environmentId.trim();
  if (!envId) {
    throw new Error(`custd: environmentId is required for ${op}`);
  }
  return envId;
}

export class AppTeamsClient {
  constructor(
    private readonly environmentId: string,
    private readonly authProjects: AuthProjectAdminClient,
  ) {}

  listMembers(organisationId: string, options?: RequestOptions): Promise<OrgMemberListResponse> {
    return this.authProjects.listEnvironmentOrgMembers(
      requireEnv(this.environmentId, "teams.listMembers"),
      organisationId,
      options,
    );
  }

  createInvitation(
    organisationId: string,
    body: OrgInvitationCreateRequest,
    options?: RequestOptions,
  ): Promise<OrgInvitationCreated> {
    return this.authProjects.createEnvironmentOrgInvitation(
      requireEnv(this.environmentId, "teams.createInvitation"),
      organisationId,
      body,
      options,
    );
  }

  /** actorSubject is the signed-in person withdrawing it: Custd refuses a server that names nobody. */
  revokeInvitation(
    organisationId: string,
    invitationId: string,
    actorSubject: string,
    options?: RequestOptions,
  ): Promise<void> {
    return this.authProjects.revokeEnvironmentOrgInvitation(
      requireEnv(this.environmentId, "teams.revokeInvitation"),
      organisationId,
      invitationId,
      actorSubject,
      options,
    );
  }

  updateMemberRoles(
    organisationId: string,
    membershipId: string,
    body: OrgMemberRolesUpdateRequest,
    options?: RequestOptions,
  ): Promise<OrgMemberRolesResponse> {
    return this.authProjects.updateEnvironmentOrgMemberRoles(
      requireEnv(this.environmentId, "teams.updateMemberRoles"),
      organisationId,
      membershipId,
      body,
      options,
    );
  }

  /** actorSubject is the signed-in person removing them: Custd refuses a server that names nobody. */
  removeMember(
    organisationId: string,
    membershipId: string,
    actorSubject: string,
    options?: RequestOptions,
  ): Promise<void> {
    return this.authProjects.removeEnvironmentOrgMember(
      requireEnv(this.environmentId, "teams.removeMember"),
      organisationId,
      membershipId,
      actorSubject,
      options,
    );
  }

  listPrincipalOrganisations(subject: string, options?: RequestOptions): Promise<PrincipalOrganisationsResponse> {
    return this.authProjects.listEnvironmentPrincipalOrganisations(
      requireEnv(this.environmentId, "teams.listPrincipalOrganisations"),
      subject,
      options,
    );
  }
}

export class AppApiKeysClient {
  constructor(
    private readonly environmentId: string,
    private readonly authProjects: AuthProjectAdminClient,
  ) {}

  create(organisationId: string, body: CreateKeyRequest, options?: RequestOptions): Promise<CreatedKeyResponse> {
    return this.authProjects.createEnvironmentOrgApiKey(
      requireEnv(this.environmentId, "apiKeys.create"),
      organisationId,
      body,
      options,
    );
  }

  list(organisationId: string, options?: RequestOptions): Promise<KeyListResponse> {
    return this.authProjects.listEnvironmentOrgApiKeys(
      requireEnv(this.environmentId, "apiKeys.list"),
      organisationId,
      options,
    );
  }

  /** actorSubject is the signed-in person revoking it: Custd refuses a server that names nobody. */
  revoke(organisationId: string, keyId: string, actorSubject: string, options?: RequestOptions): Promise<void> {
    return this.authProjects.revokeEnvironmentOrgApiKey(
      requireEnv(this.environmentId, "apiKeys.revoke"),
      organisationId,
      keyId,
      actorSubject,
      options,
    );
  }

  verify(rawKey: string, options?: RequestOptions): Promise<VerifyKeyResponse> {
    return this.authProjects.verifyEnvironmentApiKey(
      requireEnv(this.environmentId, "apiKeys.verify"),
      { key: rawKey },
      options,
    );
  }
}

const MAX_CACHED_ENTITLEMENTS = 10_000;

type EntitlementCacheEntry = {
  response: EntitlementCheckResponse;
  expiresAtMs: number;
};

export class AppEntitlementsClient {
  private readonly cache = new Map<string, EntitlementCacheEntry>();

  constructor(
    private readonly environmentId: string,
    private readonly authProjects: AuthProjectAdminClient,
    private readonly nowMs: () => number = Date.now,
  ) {}

  listPlans(options?: RequestOptions): Promise<AppPlanListResponse> {
    return this.authProjects.listEnvironmentPlans(requireEnv(this.environmentId, "entitlements.listPlans"), options);
  }

  upsertPlan(planKey: string, body: UpsertPlanRequest, options?: RequestOptions): Promise<AppPlan> {
    return this.authProjects.upsertEnvironmentPlan(
      requireEnv(this.environmentId, "entitlements.upsertPlan"),
      planKey,
      body,
      options,
    );
  }

  deletePlan(planKey: string, options?: RequestOptions): Promise<void> {
    return this.authProjects.deleteEnvironmentPlan(
      requireEnv(this.environmentId, "entitlements.deletePlan"),
      planKey,
      options,
    );
  }

  getOrgPlan(organisationId: string, options?: RequestOptions): Promise<OrgPlanView> {
    return this.authProjects.getEnvironmentOrgPlan(
      requireEnv(this.environmentId, "entitlements.getOrgPlan"),
      organisationId,
      options,
    );
  }

  upsertOrgPlan(organisationId: string, body: UpsertOrgPlanRequest, options?: RequestOptions): Promise<OrgPlanView> {
    return this.authProjects.upsertEnvironmentOrgPlan(
      requireEnv(this.environmentId, "entitlements.upsertOrgPlan"),
      organisationId,
      body,
      options,
    );
  }

  check(
    organisationId: string,
    body: EntitlementCheckRequest,
    options?: RequestOptions,
  ): Promise<EntitlementCheckResponse> {
    return this.authProjects.checkEnvironmentOrgEntitlement(
      requireEnv(this.environmentId, "entitlements.check"),
      organisationId,
      body,
      options,
    );
  }

  /**
   * Cached entitlement check honoring `cacheTtlSeconds`.
   * On non-429 4xx HTTP errors (for example 401/403 revoked keys), never serves cache and throws immediately.
   * On transient availability failures (network errors, timeouts, HTTP 429 or 5xx), returns a previously
   * cached allow with `reason: "stale_cache_unavailable"`. Without one it throws: an expired denial says nothing
   * about now. The cache holds at most 10,000 decisions.
   */
  async checkCached(
    organisationId: string,
    body: EntitlementCheckRequest,
    options?: RequestOptions,
  ): Promise<EntitlementCheckResponse> {
    requireEnv(this.environmentId, "entitlements.check");
    const key = [
      this.environmentId,
      organisationId,
      body.feature ?? "",
      body.limitKey ?? "",
      body.currentUsage ?? "",
      body.writeOperation ?? "",
    ].join("|");
    const now = this.nowMs();
    const cached = this.cache.get(key);
    if (cached && now < cached.expiresAtMs) {
      return cached.response;
    }
    try {
      const response = await this.check(organisationId, body, options);
      if (response.cacheTtlSeconds > 0) {
        this.remember(key, { response, expiresAtMs: now + response.cacheTtlSeconds * 1000 }, now);
      }
      return response;
    } catch (error) {
      if (!isTransientEntitlementError(error)) {
        this.cache.delete(key);
        throw error;
      }
      if (cached?.response.allowed) {
        return { ...cached.response, reason: "stale_cache_unavailable" };
      }
      throw error;
    }
  }

  /** Makes room by dropping expired decisions, then the oldest one. */
  private remember(key: string, entry: EntitlementCacheEntry, now: number): void {
    this.cache.delete(key);
    if (this.cache.size >= MAX_CACHED_ENTITLEMENTS) {
      for (const [old, { expiresAtMs }] of this.cache) if (expiresAtMs <= now) this.cache.delete(old);
    }
    if (this.cache.size >= MAX_CACHED_ENTITLEMENTS) {
      const [oldest] = this.cache.keys();
      this.cache.delete(oldest);
    }
    this.cache.set(key, entry);
  }

  /** Cached boolean check for a single feature key using `checkCached`. */
  async may(organisationId: string, feature: string, options?: RequestOptions): Promise<boolean> {
    const decision = await this.checkCached(organisationId, { feature }, options);
    return decision.allowed;
  }

  clearCache(): void {
    this.cache.clear();
  }
}

function extractHttpStatus(error: unknown): number | null {
  if (typeof error !== "object" || error === null) return null;
  const record = error as { status?: unknown; problem?: { status?: unknown } };
  if (typeof record.status === "number") return record.status;
  if (typeof record.problem?.status === "number") return record.problem.status;
  return null;
}

function isTransientEntitlementError(error: unknown): boolean {
  const status = extractHttpStatus(error);
  if (status !== null) {
    return status === 429 || status >= 500;
  }
  return true;
}

export class AppFeatureFlagsClient {
  constructor(
    private readonly environmentId: string,
    private readonly authProjects: AuthProjectAdminClient,
  ) {}

  list(options?: RequestOptions): Promise<FeatureFlagListResponse> {
    return this.authProjects.listEnvironmentFeatureFlags(requireEnv(this.environmentId, "featureFlags.list"), options);
  }

  upsert(flagKey: string, body: UpsertFeatureFlagRequest, options?: RequestOptions): Promise<FeatureFlag> {
    return this.authProjects.upsertEnvironmentFeatureFlag(
      requireEnv(this.environmentId, "featureFlags.upsert"),
      flagKey,
      body,
      options,
    );
  }

  delete(flagKey: string, options?: RequestOptions): Promise<void> {
    return this.authProjects.deleteEnvironmentFeatureFlag(
      requireEnv(this.environmentId, "featureFlags.delete"),
      flagKey,
      options,
    );
  }

  listForOrg(organisationId: string, options?: RequestOptions): Promise<OrgFeatureFlagsResponse> {
    return this.authProjects.listEnvironmentOrgFeatureFlags(
      requireEnv(this.environmentId, "featureFlags.listForOrg"),
      organisationId,
      options,
    );
  }

  async isEnabled(
    organisationId: string,
    flagKey: string,
    defaultValue = false,
    options?: RequestOptions,
  ): Promise<boolean> {
    const res = await this.listForOrg(organisationId, options);
    const match = res.flags.find((flag) => flag.flagKey === flagKey);
    return match ? match.enabled : defaultValue;
  }
}

export class AppInboxClient {
  constructor(
    private readonly environmentId: string,
    private readonly notifications: AppNotificationsClient,
  ) {}

  notify(body: NotifyRequest, options?: RequestOptions): Promise<NotifyResult> {
    return this.notifications.notifyRecipient(requireEnv(this.environmentId, "inbox.notify"), body, options);
  }

  list(
    recipientSubject: string,
    query: ListRecipientInboxQuery = {},
    options?: RequestOptions,
  ): Promise<InboxResponse> {
    return this.notifications.listRecipientInbox(
      requireEnv(this.environmentId, "inbox.list"),
      recipientSubject,
      query,
      options,
    );
  }

  markRead(recipientSubject: string, notificationId: string, options?: RequestOptions): Promise<MarkReadResult> {
    return this.notifications.markInboxNotificationRead(
      requireEnv(this.environmentId, "inbox.markRead"),
      recipientSubject,
      notificationId,
      options,
    );
  }

  markAllRead(
    recipientSubject: string,
    body: MarkAllReadRequest = {},
    organisationId?: string,
    options?: RequestOptions,
  ): Promise<MarkAllReadResult> {
    return this.notifications.markAllInboxNotificationsRead(
      requireEnv(this.environmentId, "inbox.markAllRead"),
      recipientSubject,
      body,
      organisationId,
      options,
    );
  }

  getPreferences(recipientSubject: string, options?: RequestOptions): Promise<NotificationPreferences> {
    return this.notifications.getNotificationPreferences(
      requireEnv(this.environmentId, "inbox.getPreferences"),
      recipientSubject,
      options,
    );
  }

  updatePreferences(
    recipientSubject: string,
    body: UpdatePreferencesRequest,
    options?: RequestOptions,
  ): Promise<NotificationPreferences> {
    return this.notifications.updateNotificationPreferences(
      requireEnv(this.environmentId, "inbox.updatePreferences"),
      recipientSubject,
      body,
      options,
    );
  }
}

export class AppWebhooksClient {
  constructor(
    private readonly environmentId: string,
    private readonly notifications: AppNotificationsClient,
  ) {}

  create(organisationId: string, body: CreateWebhookRequest, options?: RequestOptions): Promise<CreateWebhookResponse> {
    return this.notifications.createCustomerWebhook(
      requireEnv(this.environmentId, "webhooks.create"),
      organisationId,
      body,
      options,
    );
  }

  list(organisationId: string, options?: RequestOptions): Promise<ListWebhooksResponse> {
    return this.notifications.listCustomerWebhooks(
      requireEnv(this.environmentId, "webhooks.list"),
      organisationId,
      options,
    );
  }

  update(
    organisationId: string,
    webhookId: string,
    body: UpdateWebhookRequest,
    options?: RequestOptions,
  ): Promise<UpdateWebhookResponse> {
    return this.notifications.updateCustomerWebhook(
      requireEnv(this.environmentId, "webhooks.update"),
      organisationId,
      webhookId,
      body,
      options,
    );
  }

  delete(organisationId: string, webhookId: string, options?: RequestOptions): Promise<void> {
    return this.notifications.deleteCustomerWebhook(
      requireEnv(this.environmentId, "webhooks.delete"),
      organisationId,
      webhookId,
      options,
    );
  }

  emit(organisationId: string, body: EmitWebhookRequest, options?: RequestOptions): Promise<EmitWebhookResponse> {
    return this.notifications.emitCustomerWebhookEvent(
      requireEnv(this.environmentId, "webhooks.emit"),
      organisationId,
      body,
      options,
    );
  }

  listDeliveries(
    organisationId: string,
    webhookId: string,
    limit?: number,
    options?: RequestOptions,
  ): Promise<ListDeliveriesResponse> {
    return this.notifications.listCustomerWebhookDeliveries(
      requireEnv(this.environmentId, "webhooks.listDeliveries"),
      organisationId,
      webhookId,
      limit,
      options,
    );
  }

  replayDelivery(organisationId: string, deliveryId: string, options?: RequestOptions): Promise<WebhookDelivery> {
    return this.notifications.replayCustomerWebhookDelivery(
      requireEnv(this.environmentId, "webhooks.replayDelivery"),
      organisationId,
      deliveryId,
      options,
    );
  }
}

/** Codes on a durable job call Custd refuses with 409. */
export const DURABLE_JOB_PROBLEM_CODES = {
  /** An idempotency key already used in this environment for a job with other details. */
  idempotencyConflict: "durable_job_idempotency_conflict",
  /** A retry of a job that does not need attention. */
  notRetryable: "durable_job_not_retryable",
  /** A cancel of a job that is running or completed. */
  notCancellable: "durable_job_not_cancellable",
  /** A rotation within 24 hours of the last one, without force or revokePrevious. */
  signingSecretRotationInProgress: "signing_secret_rotation_in_progress",
} as const;

export type DurableJobProblemCode = (typeof DURABLE_JOB_PROBLEM_CODES)[keyof typeof DURABLE_JOB_PROBLEM_CODES];

export class AppJobsClient {
  constructor(
    private readonly environmentId: string,
    private readonly notifications: AppNotificationsClient,
  ) {}

  enqueue(body: EnqueueJobRequest, options?: RequestOptions): Promise<DurableJob> {
    return this.notifications.enqueueDurableJob(requireEnv(this.environmentId, "jobs.enqueue"), body, options);
  }

  list(query: ListDurableJobsQuery = {}, options?: RequestOptions): Promise<ListJobsResponse> {
    return this.notifications.listDurableJobs(requireEnv(this.environmentId, "jobs.list"), query, options);
  }

  get(jobId: string, options?: RequestOptions): Promise<DurableJob> {
    return this.notifications.getDurableJob(requireEnv(this.environmentId, "jobs.get"), jobId, options);
  }

  cancel(jobId: string, options?: RequestOptions): Promise<DurableJob> {
    return this.notifications.cancelDurableJob(requireEnv(this.environmentId, "jobs.cancel"), jobId, options);
  }

  retry(jobId: string, options?: RequestOptions): Promise<DurableJob> {
    return this.notifications.retryDurableJob(requireEnv(this.environmentId, "jobs.retry"), jobId, options);
  }

  /** The secret that signs X-Custd-Job-Signature. Keep it on your server. */
  signingSecret(options?: RequestOptions): Promise<SigningSecretResponse> {
    return this.notifications.getDurableJobSigningSecret(requireEnv(this.environmentId, "jobs.signingSecret"), options);
  }

  /**
   * Replaces the signing secret. The old one keeps signing X-Custd-Job-Signature-Previous for 24
   * hours, and rotating again in that time is refused (409) unless `force` or `revokePrevious` is set.
   */
  rotateSigningSecret(body?: RotateSigningSecretRequest, options?: RequestOptions): Promise<SigningSecretResponse> {
    return this.notifications.rotateDurableJobSigningSecret(
      requireEnv(this.environmentId, "jobs.rotateSigningSecret"),
      body,
      options,
    );
  }
}

export class AppSearchClient {
  constructor(
    private readonly environmentId: string,
    private readonly authProjects: AuthProjectAdminClient,
  ) {}

  indexDocuments(
    organisationId: string,
    body: IndexSearchDocumentsRequest,
    options?: RequestOptions,
  ): Promise<IndexSearchDocumentsResponse> {
    return this.authProjects.indexProcessingSearchDocuments(
      requireEnv(this.environmentId, "search.indexDocuments"),
      organisationId,
      body,
      options,
    );
  }

  deleteDocument(organisationId: string, docId: string, options?: RequestOptions): Promise<void> {
    return this.authProjects.deleteProcessingSearchDocument(
      requireEnv(this.environmentId, "search.deleteDocument"),
      organisationId,
      docId,
      options,
    );
  }

  query(organisationId: string, body: SearchQueryRequest, options?: RequestOptions): Promise<QueryResult> {
    return this.authProjects.queryProcessingSearch(
      requireEnv(this.environmentId, "search.query"),
      organisationId,
      body,
      options,
    );
  }
}

export class AppImportsClient {
  constructor(
    private readonly environmentId: string,
    private readonly authProjects: AuthProjectAdminClient,
  ) {}

  create(organisationId: string, body: CreateCSVImportRequest, options?: RequestOptions): Promise<ImportDetail> {
    return this.authProjects.createProcessingCsvImport(
      requireEnv(this.environmentId, "imports.create"),
      organisationId,
      body,
      options,
    );
  }

  get(
    organisationId: string,
    importId: string,
    query: GetProcessingCsvImportQuery = {},
    options?: RequestOptions,
  ): Promise<ImportDetail> {
    return this.authProjects.getProcessingCsvImport(
      requireEnv(this.environmentId, "imports.get"),
      organisationId,
      importId,
      query,
      options,
    );
  }

  updateMapping(
    organisationId: string,
    importId: string,
    body: UpdateCSVMappingRequest,
    options?: RequestOptions,
  ): Promise<ImportSummary> {
    return this.authProjects.updateProcessingCsvImportMapping(
      requireEnv(this.environmentId, "imports.updateMapping"),
      organisationId,
      importId,
      body,
      options,
    );
  }

  patchRows(
    organisationId: string,
    importId: string,
    body: PatchCSVRowsRequest,
    options?: RequestOptions,
  ): Promise<ImportSummary> {
    return this.authProjects.patchProcessingCsvImportRows(
      requireEnv(this.environmentId, "imports.patchRows"),
      organisationId,
      importId,
      body,
      options,
    );
  }

  commit(
    organisationId: string,
    importId: string,
    body: CommitCSVImportRequest = {},
    options?: RequestOptions,
  ): Promise<CommitResult> {
    return this.authProjects.commitProcessingCsvImport(
      requireEnv(this.environmentId, "imports.commit"),
      organisationId,
      importId,
      body,
      options,
    );
  }

  undo(organisationId: string, importId: string, options?: RequestOptions): Promise<UndoResult> {
    return this.authProjects.undoProcessingCsvImport(
      requireEnv(this.environmentId, "imports.undo"),
      organisationId,
      importId,
      options,
    );
  }

  exportCsv(
    organisationId: string,
    body: ProcessingCsvExportRequest,
    options?: RequestOptions,
  ): Promise<ProcessingCsvExportResult> {
    return this.authProjects.exportProcessingCsv(
      requireEnv(this.environmentId, "imports.exportCsv"),
      organisationId,
      body,
      options,
    );
  }
}

export class AppPdfClient {
  constructor(
    private readonly environmentId: string,
    private readonly authProjects: AuthProjectAdminClient,
  ) {}

  publishTemplate(body: PublishPDFTemplateRequest, options?: RequestOptions): Promise<TemplateRecord> {
    return this.authProjects.publishProcessingPdfTemplate(
      requireEnv(this.environmentId, "pdf.publishTemplate"),
      body,
      options,
    );
  }

  listTemplates(templateKey?: string, options?: RequestOptions): Promise<ListPDFTemplatesResponse> {
    return this.authProjects.listProcessingPdfTemplates(
      requireEnv(this.environmentId, "pdf.listTemplates"),
      templateKey,
      options,
    );
  }

  render(body: RenderPDFRequest, options?: RequestOptions): Promise<RenderPDFResponse> {
    return this.authProjects.renderProcessingPdf(requireEnv(this.environmentId, "pdf.render"), body, options);
  }
}
