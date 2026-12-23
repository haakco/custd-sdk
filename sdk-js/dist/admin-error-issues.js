/**
 * Grouped error issues, linked app-environment settings, source maps, release commits,
 * and error issue exports.
 */
export class ErrorIssueAdminClient {
    constructor(request, adminRequest, download) {
        this.request = request;
        this.download = download;
        this.adminRequest =
            adminRequest ?? ((method, path, body, options) => request(method, `/admin${path}`, body, options));
    }
    async list(query = {}) {
        const search = encodeQuery(query);
        const response = await this.request("GET", search ? `/error-issues?${search}` : "/error-issues");
        return { ...response, issues: (response.issues ?? []).map(issue) };
    }
    async get(issueUuid, companySlug) {
        const detail = await this.request("GET", scoped(issuePath(issueUuid), companySlug));
        return {
            ...detail,
            issue: issue(detail.issue),
            latestEvent: event(detail.latestEvent),
        };
    }
    async setState(issueUuid, state, companySlug) {
        const body = { state };
        return issue(await this.request("POST", scoped(`${issuePath(issueUuid)}/state`, companySlug), body));
    }
    async setSiteAppEnvironment(siteUuid, environmentId, companySlug) {
        const body = { environmentId };
        return normalizeSite(await this.request("PUT", scoped(`${sitePath(siteUuid)}/app-environment`, companySlug), body));
    }
    async listSiteAppLinkSuggestions(companySlug) {
        const response = await this.request("GET", scoped("/sites/app-link-suggestions", companySlug));
        return {
            suggestions: (response.suggestions ?? []).map((entry) => ({
                ...entry,
                candidates: entry.candidates ?? [],
            })),
        };
    }
    async setSiteErrorMessageCapture(siteUuid, enabled, companySlug) {
        const body = { enabled };
        return normalizeSite(await this.request("PUT", scoped(`${sitePath(siteUuid)}/error-message-capture`, companySlug), body));
    }
    async ensureEnvironmentServerErrorSite(environmentId, companySlug) {
        const response = await this.adminRequest("POST", scoped(`${environmentPath(environmentId)}/server-error-site`, companySlug));
        return { ...response, site: normalizeSite(response.site) };
    }
    rotateEnvironmentServerErrorSiteKey(environmentId, companySlug) {
        return this.adminRequest("POST", scoped(`${environmentPath(environmentId)}/server-error-site/rotate-key`, companySlug));
    }
    async setEnvironmentServerErrorSiteEnabled(environmentId, enabled, companySlug) {
        const body = { enabled };
        return normalizeSite(await this.adminRequest("PUT", scoped(`${environmentPath(environmentId)}/server-error-site/enabled`, companySlug), body));
    }
    async getEnvironmentAlertRecipients(environmentId, companySlug) {
        const response = await this.adminRequest("GET", scoped(`${environmentPath(environmentId)}/alert-recipients`, companySlug));
        return { ...response, recipients: response.recipients ?? [] };
    }
    async setEnvironmentAlertRecipients(environmentId, memberUuids, companySlug) {
        const response = await this.adminRequest("PUT", scoped(`${environmentPath(environmentId)}/alert-recipients`, companySlug), { memberUuids });
        return { ...response, recipients: response.recipients ?? [] };
    }
    setEnvironmentErrorMessageCapture(environmentId, enabled, companySlug) {
        const body = { enabled };
        return this.adminRequest("PUT", scoped(`${environmentPath(environmentId)}/error-message-capture`, companySlug), body);
    }
    async listSiteMobileErrorKeys(siteUuid, companySlug) {
        const response = await this.request("GET", scoped(`${sitePath(siteUuid)}/mobile-error-keys`, companySlug));
        return {
            keys: response.keys ?? [],
            mobileErrorIntakeEnabled: response.mobileErrorIntakeEnabled,
        };
    }
    createSiteMobileErrorKey(siteUuid, request, companySlug) {
        return this.request("POST", scoped(`${sitePath(siteUuid)}/mobile-error-keys`, companySlug), request);
    }
    rotateSiteMobileErrorKey(siteUuid, keyUuid, request = {}, companySlug) {
        if (request.overlapHours !== undefined &&
            (!Number.isInteger(request.overlapHours) || request.overlapHours < 0 || request.overlapHours > 168)) {
            throw new Error("custd: overlapHours must be an integer between 0 and 168");
        }
        const body = request.overlapHours === undefined ? {} : { overlapHours: request.overlapHours };
        return this.request("POST", scoped(`${mobileErrorKeyPath(siteUuid, keyUuid)}/rotate`, companySlug), body);
    }
    setSiteMobileErrorKeyEnabled(siteUuid, keyUuid, enabled, companySlug) {
        const body = { enabled };
        return this.request("PUT", scoped(`${mobileErrorKeyPath(siteUuid, keyUuid)}/enabled`, companySlug), body);
    }
    revokeSiteMobileErrorKey(siteUuid, keyUuid, companySlug) {
        return this.request("DELETE", scoped(mobileErrorKeyPath(siteUuid, keyUuid), companySlug));
    }
    setSiteMobileErrorIntakeEnabled(siteUuid, enabled, companySlug) {
        const body = { enabled };
        return this.request("PUT", scoped(`${sitePath(siteUuid)}/mobile-error-intake`, companySlug), body);
    }
    async listErrorSourceMaps(query = {}) {
        const search = encodeQuery(query);
        const response = await this.request("GET", search ? `/error-sourcemaps?${search}` : "/error-sourcemaps");
        return { ...response, sourceMaps: response.sourceMaps ?? [] };
    }
    uploadErrorSourceMap(request, companySlug) {
        return this.request("POST", scoped("/error-sourcemaps", companySlug), request);
    }
    deleteErrorSourceMap(sourceMapUuid, companySlug) {
        return this.request("DELETE", scoped(`/error-sourcemaps/${encodeURIComponent(sourceMapUuid)}`, companySlug));
    }
    deleteErrorSourceMapsByRelease(query) {
        return this.request("DELETE", `/error-sourcemaps/releases?${encodeQuery(query)}`);
    }
    upsertReleaseCommit(request, companySlug) {
        return this.request("POST", scoped("/releases/commits", companySlug), request);
    }
    /** Reads the releases still in retention, with the commit each was built from. */
    getReleaseRetentionHorizon(companySlug) {
        return this.request("GET", scoped("/releases/retention-horizon", companySlug));
    }
    async listErrorIssueExports(companySlug) {
        const response = await this.request("GET", scoped("/error-issues/exports", companySlug));
        return { exports: response.exports ?? [] };
    }
    createErrorIssueExport(request, companySlug) {
        return this.request("POST", scoped("/error-issues/exports", companySlug), request);
    }
    getErrorIssueExport(exportUuid, companySlug) {
        return this.request("GET", scoped(exportPath(exportUuid), companySlug));
    }
    downloadErrorIssueExport(exportUuid, companySlug, options) {
        if (!this.download) {
            throw new Error("custd: binary download requester is not configured");
        }
        return this.download(scoped(`${exportPath(exportUuid)}/download`, companySlug), options);
    }
}
function issue(wire) {
    return {
        ...wire,
        environments: wire.environments ?? [],
        appEnvironmentId: wire.appEnvironmentId ?? undefined,
        appName: wire.appName ?? undefined,
        environmentName: wire.environmentName ?? undefined,
        affectedUsers: wire.affectedUsers ?? 0,
    };
}
function event(wire) {
    return {
        ...wire,
        exceptions: (wire.exceptions ?? []).map((exception) => ({
            ...exception,
            frames: (exception.frames ?? []).map((frame) => ({
                ...frame,
                preContext: frame.preContext ?? [],
                postContext: frame.postContext ?? [],
            })),
        })),
    };
}
function normalizeSite(wire) {
    const { writeKey: _writeKey, ...safeSite } = wire;
    return {
        ...safeSite,
        allowedOrigins: wire.allowedOrigins ?? [],
        allowedEnvironments: wire.allowedEnvironments ?? [],
    };
}
function encodeQuery(query) {
    const params = new URLSearchParams();
    for (const [name, value] of Object.entries(query)) {
        if (value !== undefined && value !== "")
            params.set(name, String(value));
    }
    return params.toString();
}
function issuePath(issueUuid) {
    return `/error-issues/${encodeURIComponent(issueUuid)}`;
}
function exportPath(exportUuid) {
    return `/error-issues/exports/${encodeURIComponent(exportUuid)}`;
}
function sitePath(siteUuid) {
    return `/sites/${encodeURIComponent(siteUuid)}`;
}
function mobileErrorKeyPath(siteUuid, keyUuid) {
    return `${sitePath(siteUuid)}/mobile-error-keys/${encodeURIComponent(keyUuid)}`;
}
function environmentPath(environmentId) {
    return `/environments/${encodeURIComponent(environmentId)}`;
}
function scoped(path, companySlug) {
    return companySlug ? `${path}?companySlug=${encodeURIComponent(companySlug)}` : path;
}
