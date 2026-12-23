// AuthProjectAdminClient manages Custd projects, their environments, and the
// application principals a directory holds inside an environment through
// /api/v1/admin/auth-projects.
//
// Every call is a control-plane call that a machine credential may make only
// when it names the platform user it acts for. Set `owningUserUuid` on the
// call's RequestOptions and it is sent as X-Custd-Owning-User-UUID; Custd
// validates the named user as a live member of the machine caller's own
// company. A human administrator's own token subject is the actor and leaves
// the option unset.
import { appProcessingPath, } from "./admin-app-processing.js";
import { APP_REALTIME_PUBLISH_DEFAULT_TIMEOUT_MS, appRealtimePath, } from "./admin-app-realtime.js";
import { appPath, } from "./admin-apps.js";
/**
 * Raised when every step ran but the provider registrations are not known to
 * describe the environment's current configuration: the honest answer for a
 * provision that is not finished, rather than a success whose status is
 * visibly unreconciled.
 */
export class AuthProjectRealmNotConvergedError extends Error {
    constructor(reconcileNote) {
        super(`custd: auth-project realm did not converge${reconcileNote ? `: ${reconcileNote}` : ""}`);
        this.reconcileNote = reconcileNote;
        this.name = "AuthProjectRealmNotConvergedError";
    }
}
/**
 * Raised when a realm provision stops early. It carries the failed step and the
 * receipt of every step that completed.
 */
export class AuthProjectRealmProvisionError extends Error {
    constructor(failedStep, receipt, cause) {
        super(`custd: realm provision failed at step ${failedStep}`);
        this.failedStep = failedStep;
        this.receipt = receipt;
        this.name = "AuthProjectRealmProvisionError";
        this.cause = cause;
    }
}
export class AuthProjectAdminClient {
    constructor(request, nonAdminRequest) {
        this.request = request;
        this.nonAdminRequest = nonAdminRequest ?? request;
    }
    /**
     * List up to 100 environments the named owning user owns or operates. Pass the
     * previous page's `nextAfter` as `after` for the next page.
     */
    listProjects(after, options) {
        const cursor = after === undefined ? "" : after.trim();
        const path = cursor === "" ? "/auth-projects" : `/auth-projects?after=${encodeURIComponent(cursor)}`;
        return this.request("GET", path, undefined, options);
    }
    /** Create the named owning user's project ownership, identity pool and first paused environment. */
    async createProject(body, options) {
        return this.request("POST", "/auth-projects", body, requireIdempotencyKey(options));
    }
    /**
     * Record the authenticated human owner's company on an explicitly unbound historical project.
     *
     * It is the actionable step a `company_binding_required` refusal names: the body is empty, Custd
     * refuses a machine credential and a foreign rebind, and repeating it for the same company is
     * safe, so it carries no idempotency key.
     */
    bindProjectCompany(projectId, options) {
        const path = `/auth-projects/${encodeURIComponent(projectId)}/company-binding`;
        return this.request("POST", path, undefined, options);
    }
    /** Add a further environment to an existing project. The new environment starts paused. */
    createEnvironment(projectId, body, options) {
        const path = `/auth-projects/${encodeURIComponent(projectId)}/environments`;
        return this.request("POST", path, body, options);
    }
    /** Report the sessions the directory currently holds for one application principal. */
    listPrincipalSessions(projectId, environmentId, directoryId, providerSubject, options) {
        const path = `${applicationPrincipalPath(projectId, environmentId, directoryId, providerSubject)}/sessions`;
        return this.request("GET", path, undefined, options);
    }
    /** End exactly one of a principal's sessions, leaving its other sessions untouched. */
    async revokePrincipalSession(projectId, environmentId, directoryId, providerSubject, body, options) {
        const path = `${applicationPrincipalPath(projectId, environmentId, directoryId, providerSubject)}/sessions/revoke`;
        return this.request("POST", path, body, requireIdempotencyKey(options));
    }
    /** End every session the directory holds for one application principal. */
    async revokePrincipalSessions(projectId, environmentId, directoryId, providerSubject, body, options) {
        const path = `${applicationPrincipalPath(projectId, environmentId, directoryId, providerSubject)}/sessions/revoke-all`;
        return this.request("POST", path, body, requireIdempotencyKey(options));
    }
    /** Withdraw authority and revoke the sessions of every identity owned by this principal. */
    async suspendPrincipal(target, options) {
        const path = `${applicationPrincipalPath(target.projectId, target.environmentId, target.directoryId, target.providerSubject)}/suspend`;
        return this.request("POST", path, undefined, requireIdempotencyKey(options));
    }
    /** Restore authority without changing factors; a pending erasure cannot be restored. */
    async restorePrincipal(target, options) {
        const path = `${applicationPrincipalPath(target.projectId, target.environmentId, target.directoryId, target.providerSubject)}/restore`;
        return this.request("POST", path, undefined, requireIdempotencyKey(options));
    }
    /** Read the portable public record and its provider-trait completeness status. */
    exportPrincipal(target, options) {
        const path = `${applicationPrincipalPath(target.projectId, target.environmentId, target.directoryId, target.providerSubject)}/export`;
        return this.request("GET", path, undefined, options);
    }
    /** Erase the complete principal-owned mapping set through the server's durable operation. */
    async erasePrincipal(target, body, options) {
        const path = `${applicationPrincipalPath(target.projectId, target.environmentId, target.directoryId, target.providerSubject)}/erase`;
        return this.request("POST", path, body, requireIdempotencyKey(options));
    }
    /** End one application identity's membership of one organisation. */
    revokePrincipalMembership(projectId, environmentId, directoryId, providerSubject, body, options) {
        const path = `${applicationPrincipalPath(projectId, environmentId, directoryId, providerSubject)}/memberships/revoke`;
        return this.request("POST", path, body, options);
    }
    /**
     * Write the environment's desired state and return the operation receipt.
     * Custd makes it retry-safe per Idempotency-Key, so the key is required. The
     * audience binding the consumer's edge admits against is written here and read
     * back through `getEnvironmentStatus`.
     */
    async applyEnvironmentDesiredState(projectId, environmentId, body, options) {
        const path = `${environmentDesiredStatePath(projectId, environmentId)}/apply`;
        return this.request("POST", path, body, requireIdempotencyKey(options));
    }
    /** Report the field-level changes an apply would make. A preview writes nothing. */
    previewEnvironmentDesiredState(projectId, environmentId, body, options) {
        const path = `${environmentDesiredStatePath(projectId, environmentId)}/preview`;
        return this.request("POST", path, body, options);
    }
    /**
     * Read the environment's configured state and applied revision. `status.desired.audiences`
     * carries the applied audience binding and `status.environmentId` the
     * environment binding, so a caller reads the mapping back here after an apply.
     */
    getEnvironmentStatus(projectId, environmentId, options) {
        const path = `${environmentDesiredStatePath(projectId, environmentId)}/status`;
        return this.request("GET", path, undefined, options);
    }
    /** Read the environment's most recent releases. Omit `limit` for the server default (20, capped at 100). */
    listAppReleases(projectId, environmentId, limit, options) {
        const path = appReleasesPath(projectId, environmentId);
        return this.request("GET", limit ? `${path}?limit=${limit}` : path, undefined, options);
    }
    /** Record a new, pending release from its manifest. */
    createAppRelease(projectId, environmentId, body, options) {
        return this.request("POST", appReleasesPath(projectId, environmentId), body, options);
    }
    /**
     * Store one manifest file of a pending release as its raw bytes. The server
     * refuses bytes whose size or sha256 differ from the manifest.
     */
    uploadAppReleaseFile(projectId, environmentId, releaseId, filePath, bytes, options) {
        const path = `${appReleasePath(projectId, environmentId, releaseId)}/files?path=${encodeURIComponent(filePath)}`;
        return this.request("POST", path, bytes, options);
    }
    /** Read every file back and mark the release verified when all of them match the manifest. */
    verifyAppRelease(projectId, environmentId, releaseId, options) {
        const path = `${appReleasePath(projectId, environmentId, releaseId)}/verify`;
        return this.request("POST", path, undefined, options);
    }
    /** Make a verified release the one the environment's host serves. */
    promoteAppRelease(projectId, environmentId, releaseId, options) {
        const path = `${appReleasePath(projectId, environmentId, releaseId)}/promote`;
        return this.request("POST", path, undefined, options);
    }
    /** Read the environment's most recent client releases. Omit `limit` for the server default. */
    listClientReleases(projectId, environmentId, limit, options) {
        const path = clientReleasesPath(projectId, environmentId);
        return this.request("GET", limit ? `${path}?limit=${limit}` : path, undefined, options);
    }
    /** Record a new, pending client release from its manifest. */
    createClientRelease(projectId, environmentId, body, options) {
        return this.request("POST", clientReleasesPath(projectId, environmentId), body, options);
    }
    /**
     * Store one manifest file of a pending client release as its raw bytes, addressed by operating
     * system, architecture and file name. The server refuses bytes whose size or sha256 differ
     * from the manifest.
     */
    uploadClientReleaseFile(projectId, environmentId, releaseId, os, arch, name, bytes, options) {
        const path = `${clientReleasePath(projectId, environmentId, releaseId)}/files/` +
            `${encodeURIComponent(os)}/${encodeURIComponent(arch)}/${encodeURIComponent(name)}`;
        return this.request("POST", path, bytes, options);
    }
    /** Read every file back and mark the release verified when all of them match the manifest. */
    verifyClientRelease(projectId, environmentId, releaseId, options) {
        const path = `${clientReleasePath(projectId, environmentId, releaseId)}/verify`;
        return this.request("POST", path, undefined, options);
    }
    /** Stop offering a withdrawn release; latest falls back to the newest good version. */
    withdrawClientRelease(projectId, environmentId, releaseId, options) {
        const path = `${clientReleasePath(projectId, environmentId, releaseId)}/withdraw`;
        return this.request("POST", path, undefined, options);
    }
    /**
     * Create an app with hosting, traffic, error capture and app data on; `signIn` also turns on
     * invite-only sign-in. Repeating the same body and Idempotency-Key finishes a create that did
     * not complete (`app_setup_incomplete`) or reads the same app back, so the key is required.
     */
    async createApp(body, options) {
        return this.request("POST", "/apps", body, requireIdempotencyKey(options));
    }
    /** List one page of the caller's apps, worst status first. Pass the previous `nextAfter` as `after`. */
    listApps(after, options) {
        const path = after ? `/apps?after=${encodeURIComponent(after)}` : "/apps";
        return this.request("GET", path, undefined, options);
    }
    /** Read one app by its slug, with its latest release and link counts. */
    getApp(slug, options) {
        return this.request("GET", appPath(slug), undefined, options);
    }
    /** Create a CI credential that can deploy only this app, acting for the caller. Its secret is shown once. */
    createAppDeployCredential(slug, options) {
        return this.request("POST", `${appPath(slug)}/deploy-credentials`, undefined, options);
    }
    /** List the app's deploy credentials, newest first. */
    async listAppDeployCredentials(slug, options) {
        const path = `${appPath(slug)}/deploy-credentials`;
        const list = await this.request("GET", path, undefined, options);
        return { credentials: list.credentials ?? [] };
    }
    /** Create a credential that can create purchase handoffs for this app. Its secret is shown once. */
    createPurchaseHandoffCredential(slug, options) {
        return this.request("POST", `${appPath(slug)}/purchase-handoff-credentials`, undefined, options);
    }
    /** List the app's purchase handoff credentials, newest first. */
    async listPurchaseHandoffCredentials(slug, options) {
        const path = `${appPath(slug)}/purchase-handoff-credentials`;
        const list = await this.request("GET", path, undefined, options);
        return { credentials: list.credentials ?? [] };
    }
    /** Take the app offline, keeping its releases and data. The Idempotency-Key finishes an incomplete pause. */
    pauseApp(slug, options) {
        return this.request("POST", `${appPath(slug)}/pause`, undefined, requireIdempotencyKey(options));
    }
    /** Serve the app again, with its newest verified release when none is active. */
    resumeApp(slug, options) {
        return this.request("POST", `${appPath(slug)}/resume`, undefined, requireIdempotencyKey(options));
    }
    /** Retry the app's Site registration and sign-in setup from its saved hosting configuration. */
    repairApp(slug, options) {
        return this.request("POST", `${appPath(slug)}/repair`, undefined, requireIdempotencyKey(options));
    }
    /** Change who may sign in to the app. Only the project owner may. */
    setAppSignIn(slug, body, options) {
        return this.request("POST", `${appPath(slug)}/sign-in`, body, requireIdempotencyKey(options));
    }
    /**
     * Stop hosting and remove only what hosting made: the server app, releases, release objects, items
     * and hosted Site. The environment, its logins, files and project secrets stay.
     */
    removeHostedAppOnly(slug, options) {
        return this.request("DELETE", `${appPath(slug)}/hosting`, undefined, options);
    }
    /** Declare or remove the app's native sign-in client for desktop and CLI clients. */
    setAppNativeSignIn(slug, body, options) {
        return this.request("POST", `${appPath(slug)}/native-sign-in`, body, requireIdempotencyKey(options));
    }
    /** Remove a deploy credential. Repeating a delete that failed part-way finishes it. */
    async deleteAppDeployCredential(slug, clientId, options) {
        const path = `${appPath(slug)}/deploy-credentials/${encodeURIComponent(clientId)}`;
        await this.request("DELETE", path, undefined, options);
    }
    /** List the app's server credentials, newest first. */
    async listAppServerCredentials(slug, options) {
        const path = `${appPath(slug)}/server-credentials`;
        const list = await this.request("GET", path, undefined, options);
        return { credentials: list.credentials ?? [] };
    }
    /** Create an app server credential holding only the chosen services, at least one. Its secret is shown once. */
    createAppServerCredential(slug, request, options) {
        return this.request("POST", `${appPath(slug)}/server-credentials`, request, options);
    }
    /** Update the selected services and scopes on an app server credential. */
    updateAppServerCredential(slug, clientId, request, options) {
        const path = `${appPath(slug)}/server-credentials/${encodeURIComponent(clientId)}`;
        return this.request("PATCH", path, request, options);
    }
    /** Audit every company's live app server credentials for empty or unreadable scopes. Platform operators only. */
    auditAppServerCredentialScopes(options) {
        const path = "/platform/app-server-credentials/scope-audit";
        return this.request("GET", path, undefined, options);
    }
    /** Replace an app server credential's secret and return the new credential once. */
    replaceAppServerCredential(slug, clientId, options) {
        const path = `${appPath(slug)}/server-credentials/${encodeURIComponent(clientId)}/replace`;
        return this.request("POST", path, undefined, options);
    }
    /** Remove a server credential. Repeating a delete that failed part-way finishes it. */
    async deleteAppServerCredential(slug, clientId, options) {
        const path = `${appPath(slug)}/server-credentials/${encodeURIComponent(clientId)}`;
        await this.request("DELETE", path, undefined, options);
    }
    /** List active server credentials bound to a project environment (with or without a hosted app). */
    async listEnvironmentServerCredentials(environmentId, options) {
        const path = environmentServerCredentialsPath(environmentId);
        const list = await this.request("GET", path, undefined, options);
        return { credentials: list.credentials ?? [] };
    }
    /** Create an environment server credential holding only the chosen services. Secret is shown once. */
    createEnvironmentServerCredential(environmentId, request, options) {
        return this.request("POST", environmentServerCredentialsPath(environmentId), request, options);
    }
    /** Update the selected services and scopes on an environment server credential. */
    updateEnvironmentServerCredential(environmentId, clientId, request, options) {
        const path = `${environmentServerCredentialsPath(environmentId)}/${encodeURIComponent(clientId)}`;
        return this.request("PATCH", path, request, options);
    }
    /** Replace an environment server credential's secret and return the new credential once. */
    replaceEnvironmentServerCredential(environmentId, clientId, options) {
        const path = `${environmentServerCredentialsPath(environmentId)}/${encodeURIComponent(clientId)}/replace`;
        return this.request("POST", path, undefined, options);
    }
    /** Delete an environment server credential and its OAuth client. */
    async deleteEnvironmentServerCredential(environmentId, clientId, options) {
        const path = `${environmentServerCredentialsPath(environmentId)}/${encodeURIComponent(clientId)}`;
        await this.request("DELETE", path, undefined, options);
    }
    /** List the permissions the environment's application defines. */
    listAuthProjectPermissions(projectId, environmentId, options) {
        const path = `${environmentDesiredStatePath(projectId, environmentId)}/permissions`;
        return this.request("GET", path, undefined, options);
    }
    /** Create or update one permission by its slug. */
    upsertAuthProjectPermission(projectId, environmentId, permissionSlug, body, options) {
        const path = environmentPermissionPath(projectId, environmentId, permissionSlug);
        return this.request("PUT", path, body, options);
    }
    /** Delete a permission. One a role still holds is refused. */
    async deleteAuthProjectPermission(projectId, environmentId, permissionSlug, options) {
        const path = environmentPermissionPath(projectId, environmentId, permissionSlug);
        await this.request("DELETE", path, undefined, options);
    }
    /** List the environment's roles; `organisationId` adds that organisation's custom roles. */
    listAuthProjectRoles(projectId, environmentId, organisationId, options) {
        const path = environmentRolesPath(projectId, environmentId);
        const query = organisationId ? `?organisationId=${encodeURIComponent(organisationId)}` : "";
        return this.request("GET", `${path}${query}`, undefined, options);
    }
    createAuthProjectRole(projectId, environmentId, body, options) {
        return this.request("POST", environmentRolesPath(projectId, environmentId), body, options);
    }
    /** Replace a role's name and permission set. */
    updateAuthProjectRole(projectId, environmentId, roleId, body, options) {
        const path = `${environmentRolesPath(projectId, environmentId)}/${encodeURIComponent(roleId)}`;
        return this.request("PUT", path, body, options);
    }
    /** Delete a role. A built-in role, or one an active membership holds, is refused. */
    async deleteAuthProjectRole(projectId, environmentId, roleId, options) {
        const path = `${environmentRolesPath(projectId, environmentId)}/${encodeURIComponent(roleId)}`;
        await this.request("DELETE", path, undefined, options);
    }
    /** Replace the roles one membership holds. */
    setAuthProjectMembershipRoles(projectId, environmentId, membershipId, body, options) {
        const environment = environmentDesiredStatePath(projectId, environmentId);
        const path = `${environment}/memberships/${encodeURIComponent(membershipId)}/roles`;
        return this.request("PUT", path, body, options);
    }
    /** Record the app's audit events. Call it with the app's server credential. */
    recordAppAuditEvents(slug, batch, options) {
        return this.request("POST", `${appPath(slug)}/audit-events`, batch, options);
    }
    /** Record the app's usage facts. Call it with the app's server credential. */
    recordAppUsage(slug, batch, options) {
        return this.request("POST", `${appPath(slug)}/usage`, batch, options);
    }
    /**
     * Ask whether a principal is still an enabled member of the organisation with access to the app.
     * Call it with the app's server credential. A rejection means Custd could not answer, never a refusal.
     */
    checkAppPrincipalAuthority(slug, request, options) {
        const path = `${appPath(slug)}/principal-authority`;
        return this.request("POST", path, request, options);
    }
    /**
     * Publish a batch of channel revision changes for the app. Call it with the app's server
     * credential holding `apps.realtime.publish`. Applies a short default timeout when no `signal`
     * is passed so publishing never blocks an app write.
     */
    async publishAppRealtimeChanges(slug, batch, options) {
        const path = `${appRealtimePath(slug)}/changes`;
        if (options?.signal) {
            return this.nonAdminRequest("POST", path, batch, options);
        }
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), APP_REALTIME_PUBLISH_DEFAULT_TIMEOUT_MS);
        try {
            return await this.nonAdminRequest("POST", path, batch, {
                ...options,
                signal: controller.signal,
            });
        }
        finally {
            clearTimeout(timer);
        }
    }
    /**
     * Mint a short-lived listen-only grant for up to 16 channels. Call it with the app's server
     * credential holding `apps.realtime.publish` and hand the grant to the client.
     */
    createAppRealtimeGrant(slug, request, options) {
        return this.nonAdminRequest("POST", `${appRealtimePath(slug)}/grants`, request, options);
    }
    /**
     * Read visible realtime live-update state for the app. Callable with an app server credential
     * holding `apps.realtime.publish` or by a signed-in member allowed to read the app.
     */
    getAppRealtimeStatus(slug, options) {
        return this.nonAdminRequest("GET", `${appRealtimePath(slug)}/status`, undefined, options);
    }
    /** Submit a file in an organisation for asynchronous asset processing. */
    createAppProcessingJob(slug, request, options) {
        return this.nonAdminRequest("POST", `${appProcessingPath(slug)}/jobs`, request, options);
    }
    /** List processing jobs for an organisation. */
    listAppProcessingJobs(slug, organisationId, options) {
        const query = new URLSearchParams({ organisationId });
        if (options?.limit !== undefined)
            query.set("limit", String(options.limit));
        if (options?.offset !== undefined)
            query.set("offset", String(options.offset));
        return this.nonAdminRequest("GET", `${appProcessingPath(slug)}/jobs?${query.toString()}`, undefined, options
            ? {
                signal: options.signal,
                idempotencyKey: options.idempotencyKey,
                owningUserUuid: options.owningUserUuid,
                metadata: options.metadata,
            }
            : undefined);
    }
    /** Fetch one processing job by UUID for an organisation. */
    getAppProcessingJob(slug, jobId, organisationId, options) {
        const query = new URLSearchParams({ organisationId });
        return this.nonAdminRequest("GET", `${appProcessingPath(slug)}/jobs/${encodeURIComponent(jobId)}?${query.toString()}`, undefined, options);
    }
    /** Read visible asset-processing readiness and worker count for an app. */
    getAppProcessingStatus(slug, options) {
        return this.nonAdminRequest("GET", `${appProcessingPath(slug)}/status`, undefined, options);
    }
    /** Record a merged candidate provenance result for split text/description selection. */
    mergeAppProcessingCandidates(slug, request, options) {
        return this.nonAdminRequest("POST", `${appProcessingPath(slug)}/candidates/merge`, request, options);
    }
    /** Get app processing configuration (vision opt-in, model, cap, categories, month spend). */
    getAppProcessingConfig(slug, options) {
        return this.nonAdminRequest("GET", `${appProcessingPath(slug)}/config`, undefined, options);
    }
    /** Update app processing configuration. */
    updateAppProcessingConfig(slug, request, options) {
        return this.nonAdminRequest("PUT", `${appProcessingPath(slug)}/config`, request, options);
    }
    /** Get app processing monthly usage and fallback/vision job counts. */
    getAppProcessingUsage(slug, query = {}, options) {
        const params = new URLSearchParams();
        if (query.month !== undefined && query.month !== "")
            params.set("month", query.month);
        if (query.organisationId !== undefined && query.organisationId !== "") {
            params.set("organisationId", query.organisationId);
        }
        const qs = params.toString();
        return this.nonAdminRequest("GET", `${appProcessingPath(slug)}/usage${qs ? `?${qs}` : ""}`, undefined, options);
    }
    /** Remove a purchase handoff credential. Repeating a delete that failed part-way finishes it. */
    async deletePurchaseHandoffCredential(slug, clientId, options) {
        const path = `${appPath(slug)}/purchase-handoff-credentials/${encodeURIComponent(clientId)}`;
        await this.request("DELETE", path, undefined, options);
    }
    /** Read the environment's authentication hostname, its state and the CNAME target it needs. */
    getEnvironmentAuthDomain(projectId, environmentId, options) {
        return this.authDomainRequest("GET", projectId, environmentId, "", undefined, options);
    }
    /** Reserve a hostname a proven company domain covers for the environment. An uncovered host is refused with 422 auth_domain_unverified. */
    bindEnvironmentAuthDomain(projectId, environmentId, body, options) {
        return this.authDomainRequest("PUT", projectId, environmentId, "", body, options);
    }
    /** Reserve a platform-generated issuer hostname (<label>.auth.custd.com) for an installed environment. Operators only. */
    mintEnvironmentAuthDomain(projectId, environmentId, body, options) {
        return this.authDomainRequest("POST", projectId, environmentId, "/mint", body, options);
    }
    /** Claim installed capacity for a reserved realm. A replay returns the same claim. */
    admitEnvironmentAuthDomain(projectId, environmentId, options) {
        return this.authDomainRequest("POST", projectId, environmentId, "/admit", undefined, options);
    }
    /** Ask for the hostname to be reconciled again. */
    retryEnvironmentAuthDomain(projectId, environmentId, options) {
        return this.authDomainRequest("POST", projectId, environmentId, "/retry", undefined, options);
    }
    /** Disable the issuer while keeping the hostname reserved. */
    disableEnvironmentAuthDomain(projectId, environmentId, options) {
        return this.authDomainRequest("POST", projectId, environmentId, "/disable", undefined, options);
    }
    /** Start the cleanup that frees the hostname for a new binding. */
    releaseEnvironmentAuthDomain(projectId, environmentId, options) {
        return this.authDomainRequest("POST", projectId, environmentId, "/release", undefined, options);
    }
    /** Pin one realm component to an exact incident image until it expires. System operators only. */
    setEnvironmentAuthDomainImageOverride(projectId, environmentId, body, options) {
        return this.authDomainRequest("PUT", projectId, environmentId, "/image-override", body, options);
    }
    /** End the realm's incident image override. */
    clearEnvironmentAuthDomainImageOverride(projectId, environmentId, options) {
        return this.authDomainRequest("DELETE", projectId, environmentId, "/image-override", undefined, options);
    }
    /** Upload or replace the realm's brand logo. The server checks the image format from its bytes. */
    setAuthProjectBrandLogo(projectId, environmentId, logo, filename = "logo", options) {
        const form = new FormData();
        form.append("logo", logo, filename);
        const path = `${environmentDesiredStatePath(projectId, environmentId)}/brand/logo`;
        return this.request("POST", path, form, options);
    }
    /** Upload or replace the realm's browser-tab icon. A realm without one shows its logo. */
    setAuthProjectBrandFavicon(projectId, environmentId, favicon, filename = "favicon", options) {
        const form = new FormData();
        form.append("favicon", favicon, filename);
        const path = `${environmentDesiredStatePath(projectId, environmentId)}/brand/favicon`;
        return this.request("POST", path, form, options);
    }
    /** Remove the realm's favicon. */
    async clearAuthProjectBrandFavicon(projectId, environmentId, options) {
        const path = `${environmentDesiredStatePath(projectId, environmentId)}/brand/favicon`;
        await this.request("DELETE", path, undefined, options);
    }
    /** Remove the realm's brand logo. */
    async clearAuthProjectBrandLogo(projectId, environmentId, options) {
        const path = `${environmentDesiredStatePath(projectId, environmentId)}/brand/logo`;
        await this.request("DELETE", path, undefined, options);
    }
    /** List the owner and share links to app items in the environment. */
    async listEnvironmentAppLinks(projectId, environmentId, options) {
        const path = `${environmentDesiredStatePath(projectId, environmentId)}/app-links`;
        const list = await this.request("GET", path, undefined, options);
        return { links: list.links ?? [] };
    }
    authDomainRequest(method, projectId, environmentId, action, body, options) {
        const path = `${environmentDesiredStatePath(projectId, environmentId)}/domain${action}`;
        return this.request(method, path, body, options);
    }
    /** Read the environment's supported auth configuration. */
    getEnvironmentCapability(projectId, environmentId, options) {
        const path = `${environmentDesiredStatePath(projectId, environmentId)}/capability`;
        return this.request("GET", path, undefined, options);
    }
    /** Report every directory in the environment and whether it is fully stored. */
    listDirectories(projectId, environmentId, options) {
        const path = `${environmentDesiredStatePath(projectId, environmentId)}/directories`;
        return this.request("GET", path, undefined, options);
    }
    /** Enable, pause, resume or release one directory credential store. */
    async actOnDirectory(projectId, environmentId, action, body, options) {
        if (!directoryActions.includes(action)) {
            throw new Error(`custd: auth-project directory action ${String(action)} is not one of enable, pause, resume or release`);
        }
        const path = `${environmentDesiredStatePath(projectId, environmentId)}/directories/${encodeURIComponent(action)}`;
        return this.request("POST", path, body, requireIdempotencyKey(options));
    }
    /** Report the organisations one environment's directory holds. */
    listEnvironmentOrganisations(projectId, environmentId, options) {
        const path = `${environmentDesiredStatePath(projectId, environmentId)}/organisations`;
        return this.request("GET", path, undefined, options);
    }
    /** Update an organisation's MFA enforcement policy. */
    updateAuthProjectOrganisation(projectId, environmentId, organisationId, request, options) {
        const path = `${environmentDesiredStatePath(projectId, environmentId)}/organisations/${encodeURIComponent(organisationId)}`;
        return this.request("PATCH", path, request, options);
    }
    /** Bulk import application principals from structured JSON rows or a CSV string (max 500 rows). */
    importApplicationPrincipals(projectId, environmentId, input, options) {
        const body = typeof input === "string" ? { rows: parsePrincipalImportCsv(input) } : input;
        const path = `${environmentDesiredStatePath(projectId, environmentId)}/principals/import`;
        return this.request("POST", path, body, options);
    }
    /** Read the environment's account-change webhook config. */
    getAuthProjectAccountWebhook(projectId, environmentId, options) {
        const path = `${environmentDesiredStatePath(projectId, environmentId)}/account-webhooks`;
        return this.request("GET", path, undefined, options);
    }
    /** Configure the environment's account-change webhook. */
    upsertAuthProjectAccountWebhook(projectId, environmentId, request, options) {
        const path = `${environmentDesiredStatePath(projectId, environmentId)}/account-webhooks`;
        return this.request("PUT", path, request, options);
    }
    /**
     * List the application principals every directory in the environment holds. The
     * owning-user header is taken from `options` like the other project-auth reads,
     * and paging continues with the opaque `nextCursor` the previous page returned.
     */
    listPrincipals(projectId, environmentId, query = {}, options) {
        const parts = [];
        // The cursor is opaque: only an absent or genuinely empty value is dropped, and
        // every other string is url-encoded byte-for-byte without normalization.
        const cursor = query.cursor;
        if (cursor !== undefined && cursor !== "") {
            parts.push(`cursor=${encodeURIComponent(cursor)}`);
        }
        if (query.limit !== undefined && query.limit > 0) {
            parts.push(`limit=${encodeURIComponent(String(query.limit))}`);
        }
        const suffix = parts.length === 0 ? "" : `?${parts.join("&")}`;
        const path = `${environmentDesiredStatePath(projectId, environmentId)}/principals${suffix}`;
        return this.request("GET", path, undefined, options);
    }
    /** Register the environment's application clients with the provider. */
    async reconcileEnvironmentClients(projectId, environmentId, body, options) {
        const path = `${environmentDesiredStatePath(projectId, environmentId)}/clients/reconcile`;
        return this.request("POST", path, body, requireIdempotencyKey(options));
    }
    /** Report the environment's invitations, newest first. */
    listInvitations(projectId, environmentId, options) {
        const path = `${environmentDesiredStatePath(projectId, environmentId)}/invitations`;
        return this.request("GET", path, undefined, options);
    }
    /** Invite one address into a directory and return the one-time link. */
    async issueInvitation(projectId, environmentId, body, options) {
        const path = `${environmentDesiredStatePath(projectId, environmentId)}/invitations`;
        return this.request("POST", path, body, requireIdempotencyKey(options));
    }
    /** Withdraw a live invitation before it is used. */
    async revokeInvitation(projectId, environmentId, body, options) {
        const path = `${environmentDesiredStatePath(projectId, environmentId)}/invitations/revoke`;
        return this.request("POST", path, body, requireIdempotencyKey(options));
    }
    /** Replace one live invitation's link and return the fresh one-time link. */
    async redeliverInvitation(projectId, environmentId, body, options) {
        const path = `${environmentDesiredStatePath(projectId, environmentId)}/invitations/redeliver`;
        return this.request("POST", path, body, requireIdempotencyKey(options));
    }
    /** List admission state for the existing directory/provider-subject address. */
    listPrincipalAudiences(target, options) {
        const path = `${principalAudiencesPath(target)}?${new URLSearchParams({ directoryId: target.directoryId })}`;
        return this.request("GET", path, undefined, options);
    }
    /** Grant exactly one audience; idempotent and audited server-side. */
    async grantPrincipalAudience(target, body, options) {
        return this.request("POST", `${principalAudiencesPath(target)}/grant`, body, requireIdempotencyKey(options));
    }
    /** Revoke only this audience, leaving sibling audiences and organisation membership untouched.
     * Idempotent and audited server-side; no replacement audience is required.
     */
    async revokePrincipalAudience(target, body, options) {
        return this.request("POST", `${principalAudiencesPath(target)}/revoke`, body, requireIdempotencyKey(options));
    }
    /** Read one application principal's profile values. */
    getPrincipalProfile(target, options) {
        const path = `${applicationPrincipalPath(target.projectId, target.environmentId, target.directoryId, target.providerSubject)}/profile`;
        return this.request("GET", path, undefined, options);
    }
    /** Set one application principal's profile values as an upsert. */
    async setPrincipalProfile(target, body, options) {
        const path = `${applicationPrincipalPath(target.projectId, target.environmentId, target.directoryId, target.providerSubject)}/profile`;
        return this.request("POST", path, body, requireIdempotencyKey(options));
    }
    /** List the organisations one application principal may act for. */
    listPrincipalMemberships(target, options) {
        const path = `${applicationPrincipalPath(target.projectId, target.environmentId, target.directoryId, target.providerSubject)}/memberships`;
        return this.request("GET", path, undefined, options);
    }
    /** Delete a project and everything scoped to it. `confirmSlug` must name the stored project slug. */
    deleteProject(projectId, body, options) {
        const path = `/auth-projects/${encodeURIComponent(projectId)}/delete`;
        return this.request("POST", path, body, options);
    }
    /** Delete one environment without touching its siblings. `confirmSlug` must name the stored environment slug. */
    deleteEnvironment(projectId, environmentId, body, options) {
        const path = `${environmentDesiredStatePath(projectId, environmentId)}/delete`;
        return this.request("POST", path, body, options);
    }
    /**
     * Withdraw one environment's authority and reconcile its owned provider clients
     * away while retaining the environment and its identity data. It is the safe step
     * for an environment whose directory still holds a credential store, which a
     * physical delete refuses. `confirmSlug` must name the stored environment slug.
     * The route has no idempotency key: a retry resumes the provider stage.
     */
    offboardEnvironment(projectId, environmentId, body, options) {
        const path = `${environmentDesiredStatePath(projectId, environmentId)}/offboard`;
        return this.request("POST", path, body, options);
    }
    /**
     * Set one environment's identity realm up through the public control plane in
     * the order the service requires, so a consumer does not have to sequence
     * separate calls itself. Each write advances the environment's authority
     * revision, so the order matters:
     *
     * 1. Apply the desired state (which also runs the client registration it implies).
     * 2. Enable the directory credential store, naming the revision the apply produced.
     *    The service compares that revision against the environment's current revision,
     *    so a caller-supplied revision would conflict on every fresh setup.
     * 3. Reconcile the environment's clients at the revision the directory enable
     *    produced, because the enable moved the revision past the observation the apply
     *    recorded and status reports a stale observation as unreconciled.
     * 4. Read status and refuse to report success while the provider is not known to
     *    hold the configured registrations.
     *
     * Each mutating step derives a stable key from the base `idempotencyKey` in
     * options, so retrying the whole call with the same base key resumes rather
     * than duplicating. The base must be 8 to 111 characters, so every derived key
     * stays within the service's 8 to 128 bound. On failure the thrown
     * {@link AuthProjectRealmProvisionError} carries `failedStep` and the receipt
     * of every step that completed, with the original error as its `cause`.
     */
    async provisionRealm(projectId, environmentId, request, options) {
        const base = requireRealmBaseKey(options);
        const receipt = { projectId, environmentId };
        let apply;
        try {
            apply = await this.applyEnvironmentDesiredState(projectId, environmentId, request.desiredStateRequest, {
                ...options,
                idempotencyKey: `${base}:apply`,
            });
        }
        catch (error) {
            receipt.failedStep = "apply";
            throw new AuthProjectRealmProvisionError("apply", receipt, error);
        }
        receipt.apply = apply;
        // The enable names the revision the apply committed. The service compares the
        // expected revision against the environment's current revision, which the apply
        // just advanced, so the caller's read must not be reused here.
        let directory;
        try {
            directory = await this.actOnDirectory(projectId, environmentId, "enable", { poolId: request.directoryPoolId, expectedRevision: apply.revision }, { ...options, idempotencyKey: `${base}:directory-enable` });
        }
        catch (error) {
            receipt.failedStep = "directory_enable";
            throw new AuthProjectRealmProvisionError("directory_enable", receipt, error);
        }
        receipt.directory = directory;
        // Enabling advanced the revision again, so the observation the apply recorded is
        // behind the environment. Reconcile at the directory's revision to record the
        // provider state that describes the configuration as it is now.
        let reconcile;
        try {
            reconcile = await this.reconcileEnvironmentClients(projectId, environmentId, { expectedRevision: directory.revision }, { ...options, idempotencyKey: `${base}:client-reconcile` });
        }
        catch (error) {
            receipt.failedStep = "client_reconcile";
            throw new AuthProjectRealmProvisionError("client_reconcile", receipt, error);
        }
        receipt.reconcile = reconcile;
        // Status is a read, so it does not carry the workflow's write key.
        let status;
        try {
            status = await this.getEnvironmentStatus(projectId, environmentId, {
                ...options,
                idempotencyKey: undefined,
            });
        }
        catch (error) {
            receipt.failedStep = "status";
            throw new AuthProjectRealmProvisionError("status", receipt, error);
        }
        receipt.status = status;
        if (!status.reconciled) {
            receipt.failedStep = "status";
            throw new AuthProjectRealmProvisionError("status", receipt, new AuthProjectRealmNotConvergedError(status.reconcileNote));
        }
        return receipt;
    }
}
/** One directory credential-store action Custd defines. */
const directoryActions = ["enable", "pause", "resume", "release"];
// environmentDesiredStatePath addresses one environment under one project. Every
// segment is escaped so a caller-supplied identifier cannot reshape the path.
function environmentDesiredStatePath(projectId, environmentId) {
    return `/auth-projects/${encodeURIComponent(projectId)}` + `/environments/${encodeURIComponent(environmentId)}`;
}
/**
 * Parse a CSV string into `PrincipalImportRow[]`. Accepts camelCase or snake_case headers:
 * `email` (required), `firstName`/`first_name`, `lastName`/`last_name`, `passwordHash`/`password_hash`,
 * `organisationId`/`organisation_id`, `organisationSlug`/`organisation_slug`, `role`, `roles` (`;` or `|` separated).
 */
export function parsePrincipalImportCsv(csv) {
    const records = parseCsvRecords(csv);
    if (records.length === 0)
        return [];
    const headerRow = records[0];
    if (!headerRow)
        return [];
    const headers = headerRow.map((h) => h.trim().toLowerCase().replace(/_/g, ""));
    if (!headers.includes("email")) {
        throw new Error("custd: principal import CSV requires an 'email' header column");
    }
    const rows = [];
    for (let i = 1; i < records.length; i += 1) {
        const cells = records[i];
        if (!cells || cells.every((c) => c.trim() === ""))
            continue;
        const row = { email: "" };
        for (let col = 0; col < headers.length; col += 1) {
            const value = (cells[col] ?? "").trim();
            if (value === "")
                continue;
            switch (headers[col]) {
                case "email":
                    row.email = value;
                    break;
                case "firstname":
                    row.firstName = value;
                    break;
                case "lastname":
                    row.lastName = value;
                    break;
                case "passwordhash":
                    row.passwordHash = value;
                    break;
                case "organisationid":
                    row.organisationId = value;
                    break;
                case "organisationslug":
                    row.organisationSlug = value;
                    break;
                case "role":
                    row.role = value;
                    break;
                case "roles":
                    row.roles = value
                        .split(/[;|]/)
                        .map((r) => r.trim())
                        .filter((r) => r.length > 0);
                    break;
                default:
                    break;
            }
        }
        if (row.email === "") {
            throw new Error(`custd: principal import CSV row ${i + 1} is missing required email`);
        }
        rows.push(row);
    }
    return rows;
}
function parseCsvRecords(csv) {
    const input = csv.replace(/^\uFEFF/, "");
    const records = [];
    let row = [];
    let cell = "";
    let inQuotes = false;
    for (let i = 0; i < input.length; i += 1) {
        const ch = input[i];
        if (inQuotes) {
            if (ch === '"') {
                if (input[i + 1] === '"') {
                    cell += '"';
                    i += 1;
                }
                else {
                    inQuotes = false;
                }
            }
            else {
                cell += ch;
            }
            continue;
        }
        if (ch === '"') {
            inQuotes = true;
        }
        else if (ch === ",") {
            row.push(cell);
            cell = "";
        }
        else if (ch === "\r") {
            if (input[i + 1] === "\n")
                i += 1;
            row.push(cell);
            records.push(row);
            row = [];
            cell = "";
        }
        else if (ch === "\n") {
            row.push(cell);
            records.push(row);
            row = [];
            cell = "";
        }
        else {
            cell += ch;
        }
    }
    if (inQuotes) {
        throw new Error("custd: principal import CSV has an unterminated quoted field");
    }
    if (cell.length > 0 || row.length > 0) {
        row.push(cell);
        records.push(row);
    }
    return records;
}
function environmentPermissionPath(projectId, environmentId, permissionSlug) {
    return `${environmentDesiredStatePath(projectId, environmentId)}/permissions/${encodeURIComponent(permissionSlug)}`;
}
function environmentRolesPath(projectId, environmentId) {
    return `${environmentDesiredStatePath(projectId, environmentId)}/roles`;
}
function appReleasesPath(projectId, environmentId) {
    return `${environmentDesiredStatePath(projectId, environmentId)}/releases`;
}
function appReleasePath(projectId, environmentId, releaseId) {
    return `${appReleasesPath(projectId, environmentId)}/${encodeURIComponent(releaseId)}`;
}
function clientReleasesPath(projectId, environmentId) {
    return `${environmentDesiredStatePath(projectId, environmentId)}/client-releases`;
}
function clientReleasePath(projectId, environmentId, releaseId) {
    return `${clientReleasesPath(projectId, environmentId)}/${encodeURIComponent(releaseId)}`;
}
// applicationPrincipalPath addresses one application principal inside one
// directory. Every segment is escaped so a caller-supplied identifier cannot
// reshape the path.
function applicationPrincipalPath(projectId, environmentId, directoryId, providerSubject) {
    return (`/auth-projects/${encodeURIComponent(projectId)}` +
        `/environments/${encodeURIComponent(environmentId)}` +
        `/directories/${encodeURIComponent(directoryId)}` +
        `/principals/${encodeURIComponent(providerSubject)}`);
}
// requireIdempotencyKey rejects an empty key on the routes Custd makes
// retry-safe, so a caller gets one clear error instead of a service 400.
function requireIdempotencyKey(options) {
    const key = options?.idempotencyKey;
    if (typeof key !== "string" || key.trim() === "") {
        throw new Error("custd: auth-project idempotency key is required");
    }
    return options ?? {};
}
// The service bounds an Idempotency-Key at 8 to 128 characters. A realm provision
// derives one key per mutating step by appending a suffix to the caller's base key,
// so the base itself is bounded here to keep every derived key legal. The longest
// suffix is ":directory-enable" (17 characters), matching the Go contract.
const realmMinKeyLength = 8;
const realmMaxKeyLength = 128;
const realmLongestSuffix = ":directory-enable";
// requireRealmBaseKey validates the workflow's base key before any request is sent,
// so a caller gets one clear error instead of a service rejection on a derived key
// whose suffix pushed it past the bound.
function requireRealmBaseKey(options) {
    const base = options?.idempotencyKey?.trim() ?? "";
    if (base === "") {
        throw new Error("custd: auth-project realm provision requires a base idempotency key");
    }
    if (base.length < realmMinKeyLength) {
        throw new Error(`custd: auth-project realm base idempotency key must be at least ${realmMinKeyLength} characters`);
    }
    const maxBase = realmMaxKeyLength - realmLongestSuffix.length;
    if (base.length > maxBase) {
        throw new Error(`custd: auth-project realm base idempotency key must be at most ${maxBase} characters so every per-step key stays within ${realmMaxKeyLength}`);
    }
    return base;
}
// Audience routes use the same provider-subject identity, with directoryId outside the path.
function principalAudiencesPath(target) {
    return `${environmentDesiredStatePath(target.projectId, target.environmentId)}/principals/${encodeURIComponent(target.providerSubject)}/audiences`;
}
function environmentServerCredentialsPath(environmentId) {
    const trimmed = environmentId.trim();
    if (!trimmed) {
        throw new Error("custd: environmentId is required");
    }
    return `/environments/${encodeURIComponent(trimmed)}/server-credentials`;
}
