function requireEnv(environmentId, op) {
    const envId = environmentId.trim();
    if (!envId) {
        throw new Error(`custd: environmentId is required for ${op}`);
    }
    return envId;
}
export class AppTeamsClient {
    constructor(environmentId, authProjects) {
        this.environmentId = environmentId;
        this.authProjects = authProjects;
    }
    listMembers(organisationId, options) {
        return this.authProjects.listEnvironmentOrgMembers(requireEnv(this.environmentId, "teams.listMembers"), organisationId, options);
    }
    createInvitation(organisationId, body, options) {
        return this.authProjects.createEnvironmentOrgInvitation(requireEnv(this.environmentId, "teams.createInvitation"), organisationId, body, options);
    }
    /** actorSubject is the signed-in person withdrawing it: Custd refuses a server that names nobody. */
    revokeInvitation(organisationId, invitationId, actorSubject, options) {
        return this.authProjects.revokeEnvironmentOrgInvitation(requireEnv(this.environmentId, "teams.revokeInvitation"), organisationId, invitationId, actorSubject, options);
    }
    updateMemberRoles(organisationId, membershipId, body, options) {
        return this.authProjects.updateEnvironmentOrgMemberRoles(requireEnv(this.environmentId, "teams.updateMemberRoles"), organisationId, membershipId, body, options);
    }
    /** actorSubject is the signed-in person removing them: Custd refuses a server that names nobody. */
    removeMember(organisationId, membershipId, actorSubject, options) {
        return this.authProjects.removeEnvironmentOrgMember(requireEnv(this.environmentId, "teams.removeMember"), organisationId, membershipId, actorSubject, options);
    }
    listPrincipalOrganisations(subject, options) {
        return this.authProjects.listEnvironmentPrincipalOrganisations(requireEnv(this.environmentId, "teams.listPrincipalOrganisations"), subject, options);
    }
}
export class AppApiKeysClient {
    constructor(environmentId, authProjects) {
        this.environmentId = environmentId;
        this.authProjects = authProjects;
    }
    create(organisationId, body, options) {
        return this.authProjects.createEnvironmentOrgApiKey(requireEnv(this.environmentId, "apiKeys.create"), organisationId, body, options);
    }
    list(organisationId, options) {
        return this.authProjects.listEnvironmentOrgApiKeys(requireEnv(this.environmentId, "apiKeys.list"), organisationId, options);
    }
    /** actorSubject is the signed-in person revoking it: Custd refuses a server that names nobody. */
    revoke(organisationId, keyId, actorSubject, options) {
        return this.authProjects.revokeEnvironmentOrgApiKey(requireEnv(this.environmentId, "apiKeys.revoke"), organisationId, keyId, actorSubject, options);
    }
    verify(rawKey, options) {
        return this.authProjects.verifyEnvironmentApiKey(requireEnv(this.environmentId, "apiKeys.verify"), { key: rawKey }, options);
    }
}
const MAX_CACHED_ENTITLEMENTS = 10000;
export class AppEntitlementsClient {
    constructor(environmentId, authProjects, nowMs = Date.now) {
        this.environmentId = environmentId;
        this.authProjects = authProjects;
        this.nowMs = nowMs;
        this.cache = new Map();
    }
    listPlans(options) {
        return this.authProjects.listEnvironmentPlans(requireEnv(this.environmentId, "entitlements.listPlans"), options);
    }
    upsertPlan(planKey, body, options) {
        return this.authProjects.upsertEnvironmentPlan(requireEnv(this.environmentId, "entitlements.upsertPlan"), planKey, body, options);
    }
    deletePlan(planKey, options) {
        return this.authProjects.deleteEnvironmentPlan(requireEnv(this.environmentId, "entitlements.deletePlan"), planKey, options);
    }
    getOrgPlan(organisationId, options) {
        return this.authProjects.getEnvironmentOrgPlan(requireEnv(this.environmentId, "entitlements.getOrgPlan"), organisationId, options);
    }
    upsertOrgPlan(organisationId, body, options) {
        return this.authProjects.upsertEnvironmentOrgPlan(requireEnv(this.environmentId, "entitlements.upsertOrgPlan"), organisationId, body, options);
    }
    check(organisationId, body, options) {
        return this.authProjects.checkEnvironmentOrgEntitlement(requireEnv(this.environmentId, "entitlements.check"), organisationId, body, options);
    }
    /**
     * Cached entitlement check honoring `cacheTtlSeconds`.
     * On non-429 4xx HTTP errors (for example 401/403 revoked keys), never serves cache and throws immediately.
     * On transient availability failures (network errors, timeouts, HTTP 429 or 5xx), returns a previously
     * cached allow with `reason: "stale_cache_unavailable"`. Without one it throws: an expired denial says nothing
     * about now. The cache holds at most 10,000 decisions.
     */
    async checkCached(organisationId, body, options) {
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
        }
        catch (error) {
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
    remember(key, entry, now) {
        this.cache.delete(key);
        if (this.cache.size >= MAX_CACHED_ENTITLEMENTS) {
            for (const [old, { expiresAtMs }] of this.cache)
                if (expiresAtMs <= now)
                    this.cache.delete(old);
        }
        if (this.cache.size >= MAX_CACHED_ENTITLEMENTS) {
            const [oldest] = this.cache.keys();
            this.cache.delete(oldest);
        }
        this.cache.set(key, entry);
    }
    /** Cached boolean check for a single feature key using `checkCached`. */
    async may(organisationId, feature, options) {
        const decision = await this.checkCached(organisationId, { feature }, options);
        return decision.allowed;
    }
    clearCache() {
        this.cache.clear();
    }
}
function extractHttpStatus(error) {
    if (typeof error !== "object" || error === null)
        return null;
    const record = error;
    if (typeof record.status === "number")
        return record.status;
    if (typeof record.problem?.status === "number")
        return record.problem.status;
    return null;
}
function isTransientEntitlementError(error) {
    const status = extractHttpStatus(error);
    if (status !== null) {
        return status === 429 || status >= 500;
    }
    return true;
}
export class AppFeatureFlagsClient {
    constructor(environmentId, authProjects) {
        this.environmentId = environmentId;
        this.authProjects = authProjects;
    }
    list(options) {
        return this.authProjects.listEnvironmentFeatureFlags(requireEnv(this.environmentId, "featureFlags.list"), options);
    }
    upsert(flagKey, body, options) {
        return this.authProjects.upsertEnvironmentFeatureFlag(requireEnv(this.environmentId, "featureFlags.upsert"), flagKey, body, options);
    }
    delete(flagKey, options) {
        return this.authProjects.deleteEnvironmentFeatureFlag(requireEnv(this.environmentId, "featureFlags.delete"), flagKey, options);
    }
    listForOrg(organisationId, options) {
        return this.authProjects.listEnvironmentOrgFeatureFlags(requireEnv(this.environmentId, "featureFlags.listForOrg"), organisationId, options);
    }
    async isEnabled(organisationId, flagKey, defaultValue = false, options) {
        const res = await this.listForOrg(organisationId, options);
        const match = res.flags.find((flag) => flag.flagKey === flagKey);
        return match ? match.enabled : defaultValue;
    }
}
export class AppInboxClient {
    constructor(environmentId, notifications) {
        this.environmentId = environmentId;
        this.notifications = notifications;
    }
    notify(body, options) {
        return this.notifications.notifyRecipient(requireEnv(this.environmentId, "inbox.notify"), body, options);
    }
    list(recipientSubject, query = {}, options) {
        return this.notifications.listRecipientInbox(requireEnv(this.environmentId, "inbox.list"), recipientSubject, query, options);
    }
    markRead(recipientSubject, notificationId, options) {
        return this.notifications.markInboxNotificationRead(requireEnv(this.environmentId, "inbox.markRead"), recipientSubject, notificationId, options);
    }
    markAllRead(recipientSubject, body = {}, organisationId, options) {
        return this.notifications.markAllInboxNotificationsRead(requireEnv(this.environmentId, "inbox.markAllRead"), recipientSubject, body, organisationId, options);
    }
    getPreferences(recipientSubject, options) {
        return this.notifications.getNotificationPreferences(requireEnv(this.environmentId, "inbox.getPreferences"), recipientSubject, options);
    }
    updatePreferences(recipientSubject, body, options) {
        return this.notifications.updateNotificationPreferences(requireEnv(this.environmentId, "inbox.updatePreferences"), recipientSubject, body, options);
    }
}
export class AppWebhooksClient {
    constructor(environmentId, notifications) {
        this.environmentId = environmentId;
        this.notifications = notifications;
    }
    create(organisationId, body, options) {
        return this.notifications.createCustomerWebhook(requireEnv(this.environmentId, "webhooks.create"), organisationId, body, options);
    }
    list(organisationId, options) {
        return this.notifications.listCustomerWebhooks(requireEnv(this.environmentId, "webhooks.list"), organisationId, options);
    }
    update(organisationId, webhookId, body, options) {
        return this.notifications.updateCustomerWebhook(requireEnv(this.environmentId, "webhooks.update"), organisationId, webhookId, body, options);
    }
    delete(organisationId, webhookId, options) {
        return this.notifications.deleteCustomerWebhook(requireEnv(this.environmentId, "webhooks.delete"), organisationId, webhookId, options);
    }
    emit(organisationId, body, options) {
        return this.notifications.emitCustomerWebhookEvent(requireEnv(this.environmentId, "webhooks.emit"), organisationId, body, options);
    }
    listDeliveries(organisationId, webhookId, limit, options) {
        return this.notifications.listCustomerWebhookDeliveries(requireEnv(this.environmentId, "webhooks.listDeliveries"), organisationId, webhookId, limit, options);
    }
    replayDelivery(organisationId, deliveryId, options) {
        return this.notifications.replayCustomerWebhookDelivery(requireEnv(this.environmentId, "webhooks.replayDelivery"), organisationId, deliveryId, options);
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
};
export class AppJobsClient {
    constructor(environmentId, notifications) {
        this.environmentId = environmentId;
        this.notifications = notifications;
    }
    enqueue(body, options) {
        return this.notifications.enqueueDurableJob(requireEnv(this.environmentId, "jobs.enqueue"), body, options);
    }
    list(query = {}, options) {
        return this.notifications.listDurableJobs(requireEnv(this.environmentId, "jobs.list"), query, options);
    }
    get(jobId, options) {
        return this.notifications.getDurableJob(requireEnv(this.environmentId, "jobs.get"), jobId, options);
    }
    cancel(jobId, options) {
        return this.notifications.cancelDurableJob(requireEnv(this.environmentId, "jobs.cancel"), jobId, options);
    }
    retry(jobId, options) {
        return this.notifications.retryDurableJob(requireEnv(this.environmentId, "jobs.retry"), jobId, options);
    }
    /** The secret that signs X-Custd-Job-Signature. Keep it on your server. */
    signingSecret(options) {
        return this.notifications.getDurableJobSigningSecret(requireEnv(this.environmentId, "jobs.signingSecret"), options);
    }
    /**
     * Replaces the signing secret. The old one keeps signing X-Custd-Job-Signature-Previous for 24
     * hours, and rotating again in that time is refused (409) unless `force` or `revokePrevious` is set.
     */
    rotateSigningSecret(body, options) {
        return this.notifications.rotateDurableJobSigningSecret(requireEnv(this.environmentId, "jobs.rotateSigningSecret"), body, options);
    }
}
export class AppSearchClient {
    constructor(environmentId, authProjects) {
        this.environmentId = environmentId;
        this.authProjects = authProjects;
    }
    indexDocuments(organisationId, body, options) {
        return this.authProjects.indexProcessingSearchDocuments(requireEnv(this.environmentId, "search.indexDocuments"), organisationId, body, options);
    }
    deleteDocument(organisationId, docId, options) {
        return this.authProjects.deleteProcessingSearchDocument(requireEnv(this.environmentId, "search.deleteDocument"), organisationId, docId, options);
    }
    query(organisationId, body, options) {
        return this.authProjects.queryProcessingSearch(requireEnv(this.environmentId, "search.query"), organisationId, body, options);
    }
}
export class AppImportsClient {
    constructor(environmentId, authProjects) {
        this.environmentId = environmentId;
        this.authProjects = authProjects;
    }
    create(organisationId, body, options) {
        return this.authProjects.createProcessingCsvImport(requireEnv(this.environmentId, "imports.create"), organisationId, body, options);
    }
    get(organisationId, importId, query = {}, options) {
        return this.authProjects.getProcessingCsvImport(requireEnv(this.environmentId, "imports.get"), organisationId, importId, query, options);
    }
    updateMapping(organisationId, importId, body, options) {
        return this.authProjects.updateProcessingCsvImportMapping(requireEnv(this.environmentId, "imports.updateMapping"), organisationId, importId, body, options);
    }
    patchRows(organisationId, importId, body, options) {
        return this.authProjects.patchProcessingCsvImportRows(requireEnv(this.environmentId, "imports.patchRows"), organisationId, importId, body, options);
    }
    commit(organisationId, importId, body = {}, options) {
        return this.authProjects.commitProcessingCsvImport(requireEnv(this.environmentId, "imports.commit"), organisationId, importId, body, options);
    }
    undo(organisationId, importId, options) {
        return this.authProjects.undoProcessingCsvImport(requireEnv(this.environmentId, "imports.undo"), organisationId, importId, options);
    }
    exportCsv(organisationId, body, options) {
        return this.authProjects.exportProcessingCsv(requireEnv(this.environmentId, "imports.exportCsv"), organisationId, body, options);
    }
}
export class AppPdfClient {
    constructor(environmentId, authProjects) {
        this.environmentId = environmentId;
        this.authProjects = authProjects;
    }
    publishTemplate(body, options) {
        return this.authProjects.publishProcessingPdfTemplate(requireEnv(this.environmentId, "pdf.publishTemplate"), body, options);
    }
    listTemplates(templateKey, options) {
        return this.authProjects.listProcessingPdfTemplates(requireEnv(this.environmentId, "pdf.listTemplates"), templateKey, options);
    }
    render(body, options) {
        return this.authProjects.renderProcessingPdf(requireEnv(this.environmentId, "pdf.render"), body, options);
    }
}
