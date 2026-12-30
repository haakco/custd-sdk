import { type ApiRequester, type ApiResponder, type RequestOptions } from "./request.js";
import type { AdminSite, AlertMember } from "./shared-types.js";
/** App environment alert destination. */
export type AppEnvironmentAlertDestination = {
    environmentId: string;
    recipients: AlertMember[];
};
/** App error message capture response. */
export type AppErrorMessageCaptureResponse = {
    updatedCount: number;
};
/** App link candidate. */
export type AppLinkCandidate = {
    environmentId: string;
    appSlug: string;
    appName: string;
    environmentSlug: string;
    environmentName: string;
    reason: string;
    score: number;
};
/** App link suggestion. */
export type AppLinkSuggestion = {
    siteUuid: string;
    siteName: string;
    environment: string;
    candidates: AppLinkCandidate[];
};
/** App link suggestions response. */
export type AppLinkSuggestionsResponse = {
    suggestions: AppLinkSuggestion[];
};
/** Breadcrumb. */
export type ErrorIssueBreadcrumb = {
    category?: string;
    /** Facts about the breadcrumb; the keys depend on its type. */
    data?: Record<string, unknown>;
    level?: string;
    message?: string;
    timestamp?: string;
    type?: string;
};
/** Error issue. */
export type ErrorIssue = {
    uuid: string;
    siteUuid: string;
    siteName: string;
    fingerprint: string;
    exceptionType: string;
    title: string;
    culprit: string;
    platform: string;
    state: ErrorIssueState;
    eventCount: number;
    firstRelease: string;
    lastRelease: string;
    environments: string[];
    firstSeenAt: string;
    lastSeenAt: string;
    affectedUsers?: number;
    appEnvironmentId?: string;
    appName?: string;
    environmentName?: string;
    regressedAt?: string;
    resolvedAt?: string;
    resolvedRelease?: string;
};
/** Error issue detail. */
export type ErrorIssueDetail = {
    companyName: string;
    issue: ErrorIssue;
    latestEventUuid: string;
    latestEvent: ErrorIssueEvent;
    source: ErrorSource;
    symbolicationStatus?: string;
};
/** Error issue export. */
export type ErrorIssueExport = {
    uuid: string;
    format: ErrorIssueExportFormat;
    status: ErrorIssueExportStatus;
    issueCount: number;
    createdAt: string;
    appEnvironmentId?: string;
    completedAt?: string;
    errorMessage?: string;
    expiresAt?: string;
};
/** Error issue export format. */
export type ErrorIssueExportFormat = "json" | "csv";
/** Error issue export list response. */
export type ErrorIssueExportListResponse = {
    exports: ErrorIssueExport[];
};
/** Error issue export request. */
export type ErrorIssueExportRequest = {
    format: ErrorIssueExportFormat;
    appEnvironmentId?: string;
};
/** Error issue export row. */
export type ErrorIssueExportRow = {
    uuid: string;
    siteUuid: string;
    siteName: string;
    fingerprint: string;
    exceptionType: string;
    title: string;
    culprit: string;
    platform: string;
    state: ErrorIssueState;
    eventCount: number;
    affectedUsers: number;
    firstRelease: string;
    lastRelease: string;
    environments: string[];
    firstSeenAt: string;
    lastSeenAt: string;
    appEnvironmentId?: string;
    appName?: string;
    environmentName?: string;
    latestEventSummary?: string;
    regressedAt?: string;
    resolvedAt?: string;
    resolvedRelease?: string;
};
/** Error issue export row state. */
export type ErrorIssueState = "open" | "resolved" | "ignored";
/** Error issue export status. */
export type ErrorIssueExportStatus = "pending" | "completed" | "failed";
/** Error issue list response. */
export type ErrorIssueListResponse = {
    openCount: number;
    issues: ErrorIssue[];
    nextCursor?: string;
};
/** Error source. */
export type ErrorSource = {
    commit?: string;
    commitFrom?: ErrorSourceCommitFrom;
    reason?: string;
    repository?: string;
};
/** Error source commit from. */
export type ErrorSourceCommitFrom = "event" | "release";
/** Event. */
export type ErrorIssueEvent = {
    fingerprint: string;
    breadcrumbs?: ErrorIssueBreadcrumb[];
    commit?: string;
    /** Named groups of facts, such as os or runtime; any JSON. */
    contexts?: Record<string, Record<string, unknown>>;
    correlationId?: string;
    environment?: string;
    exceptions?: ErrorIssueException[];
    /** Facts the app attached; any JSON. */
    extra?: Record<string, unknown>;
    level?: string;
    logger?: string;
    message?: string;
    platform?: string;
    release?: string;
    request?: ErrorIssueRequestContext;
    runtimeName?: string;
    runtimeVersion?: string;
    sdkName?: string;
    sdkVersion?: string;
    serverName?: string;
    siteUuid?: string;
    spanId?: string;
    tags?: Record<string, string>;
    threads?: ErrorIssueThread[];
    traceId?: string;
    transaction?: string;
    truncated?: boolean;
    user?: ErrorIssueUserContext;
};
/** Exception. */
export type ErrorIssueException = {
    type: string;
    captureMechanism?: ErrorIssueExceptionCaptureMechanism;
    frames?: ErrorIssueFrame[];
    framesOmitted?: number;
    handled?: boolean;
    module?: string;
    value?: string;
};
/** Exception capture mechanism. */
export type ErrorIssueExceptionCaptureMechanism = "window_error" | "unhandled_rejection" | "browser_callback" | "react_error";
/** Frame. */
export type ErrorIssueFrame = {
    column?: number;
    contextLine?: string;
    filename?: string;
    function?: string;
    inApp?: boolean;
    line?: number;
    module?: string;
    postContext?: string[];
    preContext?: string[];
    vars?: Record<string, string>;
};
/** Most recently seen or most events first; default recent. */
export type ErrorIssueSort = "recent" | "frequent";
/** Issue state filter; default open. */
export type ErrorIssueListState = "open" | "resolved" | "ignored" | "all";
/** Mobile error intake response. */
export type MobileErrorIntakeEnabledResponse = {
    mobileErrorIntakeEnabled: boolean;
};
/** Mobile error key. */
export type MobileErrorKey = {
    keyUuid: string;
    siteUuid: string;
    name: string;
    keyPrefix: string;
    enabled: boolean;
    createdAt: string;
    updatedAt: string;
    expiresAt?: string;
    revokedAt?: string;
};
/** Mobile error key create request. */
export type MobileErrorKeyCreateRequest = {
    /** Optional label for the mobile app or platform (e.g. iOS Prod). */
    name?: string;
};
/** Mobile error key create response. */
export type MobileErrorKeyCreateResponse = {
    key: MobileErrorKey;
    /** Secret: never log it. */
    mobileKey: string;
};
/** Mobile error key list response. */
export type MobileErrorKeyListResponse = {
    mobileErrorIntakeEnabled: boolean;
    keys: MobileErrorKey[];
};
/** Mobile error key rotate request. */
export type MobileErrorKeyRotateRequest = {
    /** Hours before expiry (default 24; 0 revokes now). 0 to 168. */
    overlapHours?: number;
};
/** Mobile error key rotate response. */
export type MobileErrorKeyRotateResponse = {
    key: MobileErrorKey;
    /** Secret: never log it. */
    mobileKey: string;
    previousKey: MobileErrorKey;
};
/** Release commit request. */
export type ReleaseCommitRequest = {
    repository: string;
    releaseName: string;
    commitSha: string;
    activeUntil?: string;
};
/** Release commit summary. */
export type ReleaseCommitSummary = {
    repository: string;
    releaseName: string;
    commitSha: string;
    updatedAt: string;
    activeUntil?: string;
};
/** Request context. */
export type ErrorIssueRequestContext = {
    headers?: Record<string, string>;
    method?: string;
    query?: Record<string, string>;
    route?: string;
    statusCode?: number;
    url?: string;
};
/** Retention horizon response. */
export type ReleaseRetentionHorizon = {
    releases: ReleaseCommitSummary[];
};
/** Server error site. */
export type ServerErrorSiteResponse = {
    site: AdminSite;
    created: boolean;
    /** Whether the app received the returned writeKey. If not, set it there yourself. */
    synced: boolean;
    /** Secret: never log it. */
    writeKey?: string;
};
/** Server error site key response. */
export type ServerErrorSiteKeyResponse = {
    /** Secret: never log it. */
    writeKey: string;
    /** Whether the app received the new write key. If not, set it there yourself. */
    synced: boolean;
};
/** Source map list response. */
export type ErrorSourceMapListResponse = {
    sourceMaps: ErrorSourceMapSummary[];
    /** True when more maps match than the newest 200 listed. Narrow by Site or release. */
    truncated: boolean;
};
/** Source map release delete response. */
export type SourceMapReleaseDeleteResponse = {
    deletedCount: number;
};
/** Source map summary. */
export type ErrorSourceMapSummary = {
    uuid: string;
    siteUuid: string;
    releaseName: string;
    artifactPath: string;
    contentSha256: string;
    byteSize: number;
    createdAt: string;
};
/** Thread. */
export type ErrorIssueThread = {
    crashed?: boolean;
    current?: boolean;
    frames?: ErrorIssueFrame[];
    id?: string;
    name?: string;
};
/** Upload request. */
export type UploadErrorSourceMapRequest = {
    siteUuid: string;
    releaseName: string;
    artifactPath: string;
    content: string;
};
/** User context. */
export type ErrorIssueUserContext = {
    email?: string;
    id?: string;
    ipAddress?: string;
    username?: string;
};
/** What `list` asks for. */
export type ErrorIssueListQuery = {
    /** Tenant override for system administrators. */
    companySlug?: string;
    /** Only issues from this Site. */
    siteUuid?: string;
    /** Filter by linked auth environment UUID, or 'none' for unlinked Sites. */
    appEnvironmentId?: string;
    /** Issue state filter; default open. */
    state?: ErrorIssueListState;
    /** Only issues whose newest own frame is in this file. At most 1024 characters. */
    codePath?: string;
    /** Only issues in this function: Type.Name, or Name for any type. At most 512 characters. */
    codeFunction?: string;
    /** Only issues whose latest event has this trace. */
    traceId?: string;
    /** Most recently seen or most events first; default recent. */
    sort?: ErrorIssueSort;
    /** Page size; default 50. 1 to 200. */
    limit?: number;
    /** nextCursor from the previous page. */
    cursor?: string;
};
/** What `listErrorSourceMaps` asks for. */
export type ErrorSourceMapListQuery = {
    /** Tenant override for system administrators. */
    companySlug?: string;
    /** Optional Site UUID filter. */
    siteUuid?: string;
    /** Optional release name filter. */
    releaseName?: string;
};
/** What `deleteErrorSourceMapsByRelease` asks for. */
export type DeleteErrorSourceMapsByReleaseQuery = {
    /** Tenant override for system administrators. */
    companySlug?: string;
    /** Site UUID. */
    siteUuid: string;
    /** Release name. */
    releaseName: string;
};
/** Error issues, their exports, releases, source maps, sites and alert recipients. */
export declare class ErrorIssueAdminClient {
    private readonly request;
    private readonly respond;
    constructor(request: ApiRequester, respond: ApiResponder);
    /**
     * Ensure an app environment has a server-only error tracking Site.
     * @param environmentId Auth environment UUID.
     */
    ensureEnvironmentServerErrorSite(environmentId: string, companySlug?: string, options?: RequestOptions): Promise<ServerErrorSiteResponse>;
    /**
     * Enable or disable an environment's server error Site.
     * @param environmentId Auth environment UUID.
     * @param enabled Omitted means false.
     */
    setEnvironmentServerErrorSiteEnabled(environmentId: string, enabled?: boolean, companySlug?: string, options?: RequestOptions): Promise<AdminSite>;
    /**
     * Rotate the write key of an environment's server error Site.
     * @param environmentId Auth environment UUID.
     */
    rotateEnvironmentServerErrorSiteKey(environmentId: string, companySlug?: string, options?: RequestOptions): Promise<ServerErrorSiteKeyResponse>;
    /**
     * Toggle error message capture for all Sites linked to an environment.
     * @param environmentId Auth environment UUID.
     * @param enabled Omitted means false.
     */
    setEnvironmentErrorMessageCapture(environmentId: string, enabled?: boolean, companySlug?: string, options?: RequestOptions): Promise<AppErrorMessageCaptureResponse>;
    /**
     * Toggle error message capture for a Site.
     * @param siteUuid Site UUID.
     * @param enabled Omitted means false.
     */
    setSiteErrorMessageCapture(siteUuid: string, enabled?: boolean, companySlug?: string, options?: RequestOptions): Promise<AdminSite>;
    /**
     * Toggle mobile error intake for a Site.
     * @param siteUuid Site UUID.
     * @param enabled Omitted means false.
     */
    setSiteMobileErrorIntakeEnabled(siteUuid: string, enabled?: boolean, companySlug?: string, options?: RequestOptions): Promise<MobileErrorIntakeEnabledResponse>;
    /**
     * Create a write-only public mobile error key for a Site.
     * @param siteUuid Site UUID.
     */
    createSiteMobileErrorKey(siteUuid: string, body: MobileErrorKeyCreateRequest, companySlug?: string, options?: RequestOptions): Promise<MobileErrorKeyCreateResponse>;
    /**
     * List mobile error keys and intake switch for a Site.
     * @param siteUuid Site UUID.
     */
    listSiteMobileErrorKeys(siteUuid: string, companySlug?: string, options?: RequestOptions): Promise<MobileErrorKeyListResponse>;
    /**
     * Immediately revoke a mobile error key.
     * @param siteUuid Site UUID.
     * @param keyUuid Mobile error key UUID.
     */
    revokeSiteMobileErrorKey(siteUuid: string, keyUuid: string, companySlug?: string, options?: RequestOptions): Promise<void>;
    /**
     * Enable or disable a mobile error key.
     * @param siteUuid Site UUID.
     * @param keyUuid Mobile error key UUID.
     * @param enabled Omitted means false.
     */
    setSiteMobileErrorKeyEnabled(siteUuid: string, keyUuid: string, enabled?: boolean, companySlug?: string, options?: RequestOptions): Promise<MobileErrorKey>;
    /**
     * Rotate a mobile error key with an optional overlap period.
     * @param siteUuid Site UUID.
     * @param keyUuid Mobile error key UUID.
     */
    rotateSiteMobileErrorKey(siteUuid: string, keyUuid: string, body?: MobileErrorKeyRotateRequest, companySlug?: string, options?: RequestOptions): Promise<MobileErrorKeyRotateResponse>;
    /** List a tenant's error issues. */
    list(query?: ErrorIssueListQuery, options?: RequestOptions): Promise<ErrorIssueListResponse>;
    /**
     * Get one error issue with its latest error.
     * @param issueUuid Error issue UUID.
     */
    get(issueUuid: string, companySlug?: string, options?: RequestOptions): Promise<ErrorIssueDetail>;
    /**
     * Resolve, ignore or reopen an error issue.
     * @param issueUuid Error issue UUID.
     */
    setState(issueUuid: string, state: ErrorIssueState, companySlug?: string, options?: RequestOptions): Promise<ErrorIssue>;
    /** Create a CSV or JSON error issue export. */
    createErrorIssueExport(body: ErrorIssueExportRequest, companySlug?: string, options?: RequestOptions): Promise<ErrorIssueExport>;
    /** List recent error issue exports. */
    listErrorIssueExports(companySlug?: string, options?: RequestOptions): Promise<ErrorIssueExportListResponse>;
    /**
     * Get an error issue export status.
     * @param exportUuid Export UUID.
     */
    getErrorIssueExport(exportUuid: string, companySlug?: string, options?: RequestOptions): Promise<ErrorIssueExport>;
    /**
     * Download a completed error issue export.
     * @param exportUuid Export UUID.
     */
    downloadErrorIssueExport(exportUuid: string, companySlug?: string, options?: RequestOptions): Promise<Uint8Array>;
    /** Upload a version 3 release source map. */
    uploadErrorSourceMap(body: UploadErrorSourceMapRequest, companySlug?: string, options?: RequestOptions): Promise<ErrorSourceMapSummary>;
    /** List uploaded private release source maps. */
    listErrorSourceMaps(query?: ErrorSourceMapListQuery, options?: RequestOptions): Promise<ErrorSourceMapListResponse>;
    /** Delete all source maps for a Site release. */
    deleteErrorSourceMapsByRelease(query: DeleteErrorSourceMapsByReleaseQuery, options?: RequestOptions): Promise<SourceMapReleaseDeleteResponse>;
    /**
     * Delete a private release source map.
     * @param sourceMapUuid Source map UUID.
     */
    deleteErrorSourceMap(sourceMapUuid: string, companySlug?: string, options?: RequestOptions): Promise<void>;
    /** Record a release-to-commit mapping. */
    upsertReleaseCommit(body: ReleaseCommitRequest, companySlug?: string, options?: RequestOptions): Promise<ReleaseCommitSummary>;
    /** List active releases whose commit indexes must be retained. */
    getReleaseRetentionHorizon(companySlug?: string, options?: RequestOptions): Promise<ReleaseRetentionHorizon>;
    /**
     * Get fallback alert recipients for an app environment.
     * @param environmentId Auth environment UUID.
     */
    getEnvironmentAlertRecipients(environmentId: string, companySlug?: string, options?: RequestOptions): Promise<AppEnvironmentAlertDestination>;
    /**
     * Replace fallback alert recipients for an app environment.
     * @param environmentId Auth environment UUID.
     */
    setEnvironmentAlertRecipients(environmentId: string, memberUuids?: string[], companySlug?: string, options?: RequestOptions): Promise<AppEnvironmentAlertDestination>;
    /** Suggest non-binding app environment links for unlinked Sites. */
    listSiteAppLinkSuggestions(companySlug?: string, options?: RequestOptions): Promise<AppLinkSuggestionsResponse>;
    /**
     * Link or unlink a Site from an app environment.
     * @param siteUuid Site UUID.
     * @param environmentId Auth environment UUID to link; null or omitted unlinks.
     */
    setSiteAppEnvironment(siteUuid: string, environmentId?: string | null, companySlug?: string, options?: RequestOptions): Promise<AdminSite>;
}
