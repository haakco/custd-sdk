import type {
  AppRealtimeGrant,
  AppRealtimeGrantRequest,
  AppRealtimePublishBatch,
  AppRealtimePublishResult,
  AppRealtimeStatus,
} from "./admin-app-realtime.js";
import type { AdminAuditNamespace } from "./admin-audit.js";
import type {
  AppAuditEventBatch,
  AppPrincipalAuthorityDecision,
  AppPrincipalAuthorityRequest,
  AppProcessingConfig,
  AppProcessingCreateJobRequest,
  AppProcessingJob,
  AppProcessingJobList,
  AppProcessingListJobsOptions,
  AppProcessingMergeCandidatesRequest,
  AppProcessingStatus,
  AppProcessingUsage,
  AppProcessingUsageQuery,
  AppUsageBatch,
  AppWriteResult,
  ListEnvironmentOrgAuditEventsQuery,
  OrgAuditListResponse,
  UpdateAppProcessingConfigRequest,
} from "./admin-auth-project-calls.js";
import type { AuthProjectAdminClient } from "./admin-auth-projects.js";
import type { UsageAdminClient, UsageQuery, UsageReport } from "./admin-usage.js";
import type { AppFilesClient } from "./app-files.js";
import type { AppNotificationsClient } from "./app-notifications.js";
import {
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
} from "./app-steps-2-to-6.js";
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
  checkApplicationAuthority: (
    request: ApplicationAuthorityRequest,
    options?: RequestOptions,
  ) => Promise<ApplicationAuthorityDecision>;
};

export class AppRealtimeClient {
  constructor(private readonly authProjects: AuthProjectAdminClient) {}

  publishChanges(
    environmentId: string,
    batch: AppRealtimePublishBatch,
    options?: RequestOptions,
  ): Promise<AppRealtimePublishResult> {
    return this.authProjects.publishAppRealtimeChanges(environmentId, batch, options);
  }

  createGrant(
    environmentId: string,
    request: AppRealtimeGrantRequest,
    options?: RequestOptions,
  ): Promise<AppRealtimeGrant> {
    return this.authProjects.createAppRealtimeGrant(environmentId, request, options);
  }

  getStatus(environmentId: string, options?: RequestOptions): Promise<AppRealtimeStatus> {
    return this.authProjects.getAppRealtimeStatus(environmentId, options);
  }
}

export class AppProcessingClient {
  constructor(private readonly authProjects: AuthProjectAdminClient) {}

  createJob(
    environmentId: string,
    body: AppProcessingCreateJobRequest,
    options?: RequestOptions,
  ): Promise<AppProcessingJob> {
    return this.authProjects.createAppProcessingJob(environmentId, body, options);
  }

  listJobs(
    environmentId: string,
    organisationId?: string,
    options?: AppProcessingListJobsOptions,
  ): Promise<AppProcessingJobList> {
    return this.authProjects.listAppProcessingJobs(environmentId, organisationId, options);
  }

  getJob(
    environmentId: string,
    jobId: string,
    organisationId?: string,
    options?: RequestOptions,
  ): Promise<AppProcessingJob> {
    return this.authProjects.getAppProcessingJob(environmentId, jobId, organisationId, options);
  }

  getStatus(environmentId: string, options?: RequestOptions): Promise<AppProcessingStatus> {
    return this.authProjects.getAppProcessingStatus(environmentId, options);
  }

  mergeCandidates(
    environmentId: string,
    body: AppProcessingMergeCandidatesRequest,
    options?: RequestOptions,
  ): Promise<AppProcessingJob> {
    return this.authProjects.mergeAppProcessingCandidates(environmentId, body, options);
  }

  getConfig(environmentId: string, options?: RequestOptions): Promise<AppProcessingConfig> {
    return this.authProjects.getAppProcessingConfig(environmentId, options);
  }

  updateConfig(
    environmentId: string,
    body: UpdateAppProcessingConfigRequest,
    options?: RequestOptions,
  ): Promise<AppProcessingConfig> {
    return this.authProjects.updateAppProcessingConfig(environmentId, body, options);
  }

  getUsage(
    environmentId: string,
    query?: AppProcessingUsageQuery,
    options?: RequestOptions,
  ): Promise<AppProcessingUsage> {
    return this.authProjects.getAppProcessingUsage(environmentId, query, options);
  }
}

export class AppAuditClient {
  constructor(
    private readonly environmentId: string,
    private readonly authProjects: AuthProjectAdminClient,
    private readonly audit: AdminAuditNamespace,
  ) {}

  recordEvents(slug: string, batch: AppAuditEventBatch, options?: RequestOptions): Promise<AppWriteResult> {
    return this.authProjects.recordAppAuditEvents(slug, batch, options);
  }

  recordEnvironmentEvents(batch: AppAuditEventBatch, options?: RequestOptions): Promise<AppWriteResult> {
    return this.recordEventsForEnvironment(this.environmentId, batch, options);
  }

  recordEventsForEnvironment(
    environmentId: string,
    batch: AppAuditEventBatch,
    options?: RequestOptions,
  ): Promise<AppWriteResult> {
    const envId = environmentId.trim();
    if (!envId) {
      throw new Error("custd: environmentId is required for environment audit events");
    }
    return this.authProjects.recordEnvironmentAuditEvents(envId, batch, options);
  }

  listEvents(...args: Parameters<AdminAuditNamespace["listEvents"]>): ReturnType<AdminAuditNamespace["listEvents"]> {
    return this.audit.listEvents(...args);
  }

  getEvent(...args: Parameters<AdminAuditNamespace["getEvent"]>): ReturnType<AdminAuditNamespace["getEvent"]> {
    return this.audit.getEvent(...args);
  }

  listOrgEvents(
    organisationId: string,
    query: ListEnvironmentOrgAuditEventsQuery = {},
    options?: RequestOptions,
  ): Promise<OrgAuditListResponse> {
    const envId = this.environmentId.trim();
    if (!envId) {
      throw new Error("custd: environmentId is required for org audit events");
    }
    return this.authProjects.listEnvironmentOrgAuditEvents(envId, organisationId, query, options);
  }
}

export class AppUsageClient {
  constructor(
    private readonly environmentId: string,
    private readonly authProjects: AuthProjectAdminClient,
    private readonly usage: UsageAdminClient,
  ) {}

  record(slug: string, batch: AppUsageBatch, options?: RequestOptions): Promise<AppWriteResult> {
    return this.authProjects.recordAppUsage(slug, batch, options);
  }

  recordEnvironment(batch: AppUsageBatch, options?: RequestOptions): Promise<AppWriteResult> {
    return this.recordForEnvironment(this.environmentId, batch, options);
  }

  recordForEnvironment(environmentId: string, batch: AppUsageBatch, options?: RequestOptions): Promise<AppWriteResult> {
    const envId = environmentId.trim();
    if (!envId) {
      throw new Error("custd: environmentId is required for environment usage");
    }
    return this.authProjects.recordEnvironmentUsage(envId, batch, options);
  }

  get(query?: UsageQuery, options?: RequestOptions): Promise<UsageReport> {
    return this.usage.get(query, options);
  }
}

export class AppAuthorityClient {
  constructor(
    private readonly environmentId: string,
    private readonly authProjects: AuthProjectAdminClient,
    private readonly checkTokenFn: (
      request: ApplicationAuthorityRequest,
      options?: RequestOptions,
    ) => Promise<ApplicationAuthorityDecision>,
  ) {}

  checkToken(request: ApplicationAuthorityRequest, options?: RequestOptions): Promise<ApplicationAuthorityDecision> {
    return this.checkTokenFn(request, options);
  }

  checkPrincipal(
    slug: string,
    body: AppPrincipalAuthorityRequest,
    options?: RequestOptions,
  ): Promise<AppPrincipalAuthorityDecision> {
    return this.authProjects.checkAppPrincipalAuthority(slug, body, options);
  }

  checkEnvironmentPrincipal(
    body: AppPrincipalAuthorityRequest,
    options?: RequestOptions,
  ): Promise<AppPrincipalAuthorityDecision> {
    return this.checkPrincipalForEnvironment(this.environmentId, body, options);
  }

  checkPrincipalForEnvironment(
    environmentId: string,
    body: AppPrincipalAuthorityRequest,
    options?: RequestOptions,
  ): Promise<AppPrincipalAuthorityDecision> {
    const envId = environmentId.trim();
    if (!envId) {
      throw new Error("custd: environmentId is required for environment principal authority check");
    }
    return this.authProjects.checkEnvironmentPrincipalAuthority(envId, body, options);
  }
}

/** Server-side application facade exposed at `client.app`. */
export class AppClient {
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

  private readonly fetchImpl: typeof fetch;

  constructor(deps: AppClientDeps) {
    this.environmentId = (deps.config.environmentId ?? "").trim();
    this.issuer = (deps.config.issuer ?? "").trim() || undefined;
    this.applicationAudience = (deps.config.applicationAudience ?? "").trim() || undefined;
    this.applicationNativeAudience = (deps.config.applicationNativeAudience ?? "").trim() || undefined;
    this.errorWriteKey = (deps.config.errorWriteKey ?? "").trim() || undefined;
    this.files = deps.files;
    this.notifications = deps.notifications;
    this.realtime = new AppRealtimeClient(deps.authProjects);
    this.processing = new AppProcessingClient(deps.authProjects);
    this.audit = new AppAuditClient(this.environmentId, deps.authProjects, deps.audit);
    this.usage = new AppUsageClient(this.environmentId, deps.authProjects, deps.usage);
    this.authority = new AppAuthorityClient(this.environmentId, deps.authProjects, deps.checkApplicationAuthority);
    this.teams = new AppTeamsClient(this.environmentId, deps.authProjects);
    this.apiKeys = new AppApiKeysClient(this.environmentId, deps.authProjects);
    this.entitlements = new AppEntitlementsClient(this.environmentId, deps.authProjects);
    this.featureFlags = new AppFeatureFlagsClient(this.environmentId, deps.authProjects);
    this.inbox = new AppInboxClient(this.environmentId, deps.notifications);
    this.webhooks = new AppWebhooksClient(this.environmentId, deps.notifications);
    this.jobs = new AppJobsClient(this.environmentId, deps.notifications);
    this.search = new AppSearchClient(this.environmentId, deps.authProjects);
    this.imports = new AppImportsClient(this.environmentId, deps.authProjects);
    this.pdf = new AppPdfClient(this.environmentId, deps.authProjects);
    this.fetchImpl = deps.fetch;
  }

  /**
   * Builds an `ApplicationTokenVerifier` using `CUSTD_ISSUER`, `CUSTD_APPLICATION_AUDIENCE`,
   * and `CUSTD_ENVIRONMENT_ID` configured on the client.
   */
  verifier(overrides: Partial<ApplicationTokenVerifierConfig> = {}): ApplicationTokenVerifier {
    return this.buildVerifier(this.applicationAudience, "CUSTD_APPLICATION_AUDIENCE", overrides);
  }

  /** Builds an `ApplicationTokenVerifier` for `CUSTD_APPLICATION_NATIVE_AUDIENCE`. */
  nativeVerifier(overrides: Partial<ApplicationTokenVerifierConfig> = {}): ApplicationTokenVerifier {
    return this.buildVerifier(this.applicationNativeAudience, "CUSTD_APPLICATION_NATIVE_AUDIENCE", overrides);
  }

  private buildVerifier(
    defaultAudience: string | undefined,
    audienceEnvName: string,
    overrides: Partial<ApplicationTokenVerifierConfig>,
  ): ApplicationTokenVerifier {
    const issuer = (overrides.issuer ?? this.issuer ?? "").trim();
    const audience = (overrides.audience ?? defaultAudience ?? "").trim();
    const environmentId = (overrides.environmentId ?? this.environmentId ?? "").trim();
    const missing: string[] = [];
    if (!issuer) missing.push("CUSTD_ISSUER");
    if (!audience) missing.push(audienceEnvName);
    if (!environmentId) missing.push("CUSTD_ENVIRONMENT_ID");
    if (missing.length > 0) {
      throw new Error(`custd: app verifier requires ${missing.join(", ")}`);
    }
    return new ApplicationTokenVerifier({
      ...overrides,
      issuer,
      audience,
      environmentId,
      fetch: overrides.fetch ?? this.fetchImpl,
    });
  }
}
