import { AppApiKeysClient, AppEntitlementsClient, AppFeatureFlagsClient, AppImportsClient, AppInboxClient, AppJobsClient, AppPdfClient, AppSearchClient, AppTeamsClient, AppWebhooksClient, } from "./app-steps-2-to-6.js";
import { ApplicationTokenVerifier } from "./application-token-verifier.js";
export class AppRealtimeClient {
    constructor(authProjects) {
        this.authProjects = authProjects;
    }
    publishChanges(environmentId, batch, options) {
        return this.authProjects.publishAppRealtimeChanges(environmentId, batch, options);
    }
    createGrant(environmentId, request, options) {
        return this.authProjects.createAppRealtimeGrant(environmentId, request, options);
    }
    getStatus(environmentId, options) {
        return this.authProjects.getAppRealtimeStatus(environmentId, options);
    }
}
export class AppProcessingClient {
    constructor(authProjects) {
        this.authProjects = authProjects;
    }
    createJob(environmentId, body, options) {
        return this.authProjects.createAppProcessingJob(environmentId, body, options);
    }
    listJobs(environmentId, organisationId, options) {
        return this.authProjects.listAppProcessingJobs(environmentId, organisationId, options);
    }
    getJob(environmentId, jobId, organisationId, options) {
        return this.authProjects.getAppProcessingJob(environmentId, jobId, organisationId, options);
    }
    getStatus(environmentId, options) {
        return this.authProjects.getAppProcessingStatus(environmentId, options);
    }
    mergeCandidates(environmentId, body, options) {
        return this.authProjects.mergeAppProcessingCandidates(environmentId, body, options);
    }
    getConfig(environmentId, options) {
        return this.authProjects.getAppProcessingConfig(environmentId, options);
    }
    updateConfig(environmentId, body, options) {
        return this.authProjects.updateAppProcessingConfig(environmentId, body, options);
    }
    getUsage(environmentId, query, options) {
        return this.authProjects.getAppProcessingUsage(environmentId, query, options);
    }
}
export class AppAuditClient {
    constructor(environmentId, authProjects, audit) {
        this.environmentId = environmentId;
        this.authProjects = authProjects;
        this.audit = audit;
    }
    recordEvents(slug, batch, options) {
        return this.authProjects.recordAppAuditEvents(slug, batch, options);
    }
    recordEnvironmentEvents(batch, options) {
        return this.recordEventsForEnvironment(this.environmentId, batch, options);
    }
    recordEventsForEnvironment(environmentId, batch, options) {
        const envId = environmentId.trim();
        if (!envId) {
            throw new Error("custd: environmentId is required for environment audit events");
        }
        return this.authProjects.recordEnvironmentAuditEvents(envId, batch, options);
    }
    listEvents(...args) {
        return this.audit.listEvents(...args);
    }
    getEvent(...args) {
        return this.audit.getEvent(...args);
    }
    listOrgEvents(organisationId, query = {}, options) {
        const envId = this.environmentId.trim();
        if (!envId) {
            throw new Error("custd: environmentId is required for org audit events");
        }
        return this.authProjects.listEnvironmentOrgAuditEvents(envId, organisationId, query, options);
    }
}
export class AppUsageClient {
    constructor(environmentId, authProjects, usage) {
        this.environmentId = environmentId;
        this.authProjects = authProjects;
        this.usage = usage;
    }
    record(slug, batch, options) {
        return this.authProjects.recordAppUsage(slug, batch, options);
    }
    recordEnvironment(batch, options) {
        return this.recordForEnvironment(this.environmentId, batch, options);
    }
    recordForEnvironment(environmentId, batch, options) {
        const envId = environmentId.trim();
        if (!envId) {
            throw new Error("custd: environmentId is required for environment usage");
        }
        return this.authProjects.recordEnvironmentUsage(envId, batch, options);
    }
    get(query, options) {
        return this.usage.get(query, options);
    }
}
export class AppAuthorityClient {
    constructor(environmentId, authProjects, checkTokenFn) {
        this.environmentId = environmentId;
        this.authProjects = authProjects;
        this.checkTokenFn = checkTokenFn;
    }
    checkToken(request, options) {
        return this.checkTokenFn(request, options);
    }
    checkPrincipal(slug, body, options) {
        return this.authProjects.checkAppPrincipalAuthority(slug, body, options);
    }
    checkEnvironmentPrincipal(body, options) {
        return this.checkPrincipalForEnvironment(this.environmentId, body, options);
    }
    checkPrincipalForEnvironment(environmentId, body, options) {
        const envId = environmentId.trim();
        if (!envId) {
            throw new Error("custd: environmentId is required for environment principal authority check");
        }
        return this.authProjects.checkEnvironmentPrincipalAuthority(envId, body, options);
    }
}
/** Server-side application facade exposed at `client.app`. */
export class AppClient {
    constructor(deps) {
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
    verifier(overrides = {}) {
        return this.buildVerifier(this.applicationAudience, "CUSTD_APPLICATION_AUDIENCE", overrides);
    }
    /** Builds an `ApplicationTokenVerifier` for `CUSTD_APPLICATION_NATIVE_AUDIENCE`. */
    nativeVerifier(overrides = {}) {
        return this.buildVerifier(this.applicationNativeAudience, "CUSTD_APPLICATION_NATIVE_AUDIENCE", overrides);
    }
    buildVerifier(defaultAudience, audienceEnvName, overrides) {
        const issuer = (overrides.issuer ?? this.issuer ?? "").trim();
        const audience = (overrides.audience ?? defaultAudience ?? "").trim();
        const environmentId = (overrides.environmentId ?? this.environmentId ?? "").trim();
        const missing = [];
        if (!issuer)
            missing.push("CUSTD_ISSUER");
        if (!audience)
            missing.push(audienceEnvName);
        if (!environmentId)
            missing.push("CUSTD_ENVIRONMENT_ID");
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
