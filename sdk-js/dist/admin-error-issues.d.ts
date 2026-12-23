/**
 * Grouped error issues, linked app-environment settings, source maps, release commits,
 * and error issue exports.
 */
import type { AdminSite, AdminSiteWriteKeyResponse, RequestOptions } from "./index.js";
type NonAdminRequester = <T>(method: string, path: string, body?: unknown, options?: RequestOptions) => Promise<T>;
type BinaryDownloader = (path: string, options?: RequestOptions) => Promise<Uint8Array>;
export type ErrorIssueState = "open" | "resolved" | "ignored";
export type ErrorIssueListState = ErrorIssueState | "all";
export type ErrorIssueSort = "recent" | "frequent";
export type ErrorIssue = {
    uuid: string;
    siteUuid: string;
    siteName: string;
    fingerprint: string;
    title: string;
    exceptionType: string;
    culprit: string;
    platform: string;
    state: ErrorIssueState;
    eventCount: number;
    environments: string[];
    firstSeenAt: string;
    lastSeenAt: string;
    firstRelease: string;
    lastRelease: string;
    regressedAt?: string;
    resolvedAt?: string;
    resolvedRelease?: string;
    appEnvironmentId?: string;
    appName?: string;
    environmentName?: string;
    affectedUsers: number;
};
export type ErrorIssueListQuery = {
    companySlug?: string;
    siteUuid?: string;
    appEnvironmentId?: string;
    state?: ErrorIssueListState;
    sort?: ErrorIssueSort;
    limit?: number;
    cursor?: string;
};
export type ErrorIssueListResponse = {
    issues: ErrorIssue[];
    openCount: number;
    nextCursor?: string;
};
export type ErrorIssueFrame = {
    filename?: string;
    function?: string;
    module?: string;
    line?: number;
    column?: number;
    inApp?: boolean;
    contextLine?: string;
    preContext: string[];
    postContext: string[];
};
export type ErrorIssueException = {
    captureMechanism?: string;
    type: string;
    value?: string;
    module?: string;
    handled?: boolean;
    frames: ErrorIssueFrame[];
    framesOmitted?: number;
};
export type ErrorIssueEvent = {
    fingerprint: string;
    exceptions: ErrorIssueException[];
    level?: string;
    platform?: string;
    release?: string;
    environment?: string;
    siteUuid?: string;
    correlationId?: string;
    runtimeName?: string;
    runtimeVersion?: string;
    sdkName?: string;
    sdkVersion?: string;
    truncated?: boolean;
};
export type ErrorIssueDetail = {
    companyName?: string;
    issue: ErrorIssue;
    latestEventUuid: string;
    latestEvent: ErrorIssueEvent;
};
export type ErrorIssueStateRequest = {
    state: ErrorIssueState;
};
export type SiteAppEnvironmentLinkRequest = {
    environmentId: string | null;
};
export type ErrorMessageCaptureRequest = {
    enabled: boolean;
};
export type ServerErrorSiteEnabledRequest = {
    enabled: boolean;
};
export type ServerErrorSiteResponse = {
    site: AdminSite;
    created: boolean;
    writeKey?: string;
};
export type AppLinkCandidate = {
    environmentId: string;
    appSlug: string;
    appName: string;
    environmentSlug: string;
    environmentName: string;
    reason: string;
    score: number;
};
export type AppLinkSuggestion = {
    siteUuid: string;
    siteName: string;
    environment: string;
    candidates: AppLinkCandidate[];
};
export type AppLinkSuggestionsResponse = {
    suggestions: AppLinkSuggestion[];
};
export type ErrorAlertMember = {
    userUuid: string;
    name: string;
    email: string;
};
export type AppEnvironmentAlertDestination = {
    environmentId: string;
    recipients: ErrorAlertMember[];
};
export type AppErrorMessageCaptureResponse = {
    updatedCount: number;
};
export type ErrorSourceMapSummary = {
    uuid: string;
    siteUuid: string;
    releaseName: string;
    artifactPath: string;
    contentSha256: string;
    byteSize: number;
    createdAt: string;
};
export type ErrorSourceMapListQuery = {
    companySlug?: string;
    siteUuid?: string;
    releaseName?: string;
};
/** `truncated` is true when more maps match than the newest 200 listed: narrow by Site or release. */
export type ErrorSourceMapListResponse = {
    sourceMaps: ErrorSourceMapSummary[];
    truncated: boolean;
};
export type UploadErrorSourceMapRequest = {
    siteUuid: string;
    releaseName: string;
    artifactPath: string;
    content: string;
};
export type DeleteErrorSourceMapsByReleaseQuery = {
    siteUuid: string;
    releaseName: string;
    companySlug?: string;
};
export type SourceMapReleaseDeleteResponse = {
    deletedCount: number;
};
export type ReleaseCommitRequest = {
    repository: string;
    releaseName: string;
    commitSha: string;
    activeUntil?: string;
};
export type ReleaseCommitSummary = {
    repository: string;
    releaseName: string;
    commitSha: string;
    updatedAt: string;
    activeUntil?: string;
};
/** The commits of the releases still in retention. */
export type ReleaseRetentionHorizon = {
    releases: ReleaseCommitSummary[];
};
export type MobileErrorKey = {
    keyUuid: string;
    siteUuid: string;
    name: string;
    keyPrefix: string;
    enabled: boolean;
    expiresAt?: string;
    revokedAt?: string;
    createdAt: string;
    updatedAt: string;
};
export type MobileErrorKeyListResponse = {
    keys: MobileErrorKey[];
    mobileErrorIntakeEnabled: boolean;
};
export type MobileErrorKeyCreateRequest = {
    /** A label for the mobile app or platform. */
    name?: string;
};
export type MobileErrorKeyCreateResponse = {
    key: MobileErrorKey;
    mobileKey: string;
};
export type MobileErrorKeyRotateRequest = {
    overlapHours?: number;
};
export type MobileErrorKeyRotateResponse = {
    key: MobileErrorKey;
    mobileKey: string;
    previousKey: MobileErrorKey;
};
export type MobileErrorKeyEnabledRequest = {
    enabled: boolean;
};
export type MobileErrorIntakeEnabledRequest = {
    enabled: boolean;
};
export type MobileErrorIntakeEnabledResponse = {
    mobileErrorIntakeEnabled: boolean;
};
export type ErrorIssueExportFormat = "json" | "csv";
export type ErrorIssueExportStatus = "pending" | "completed" | "failed";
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
export type ErrorIssueExportListResponse = {
    exports: ErrorIssueExport[];
};
export type ErrorIssueExportRequest = {
    format: ErrorIssueExportFormat;
    appEnvironmentId?: string;
};
export declare class ErrorIssueAdminClient {
    private readonly request;
    private readonly download?;
    private readonly adminRequest;
    constructor(request: NonAdminRequester, adminRequest?: NonAdminRequester, download?: BinaryDownloader | undefined);
    list(query?: ErrorIssueListQuery): Promise<ErrorIssueListResponse>;
    get(issueUuid: string, companySlug?: string): Promise<ErrorIssueDetail>;
    setState(issueUuid: string, state: ErrorIssueState, companySlug?: string): Promise<ErrorIssue>;
    setSiteAppEnvironment(siteUuid: string, environmentId: string | null, companySlug?: string): Promise<AdminSite>;
    listSiteAppLinkSuggestions(companySlug?: string): Promise<AppLinkSuggestionsResponse>;
    setSiteErrorMessageCapture(siteUuid: string, enabled: boolean, companySlug?: string): Promise<AdminSite>;
    ensureEnvironmentServerErrorSite(environmentId: string, companySlug?: string): Promise<ServerErrorSiteResponse>;
    rotateEnvironmentServerErrorSiteKey(environmentId: string, companySlug?: string): Promise<AdminSiteWriteKeyResponse>;
    setEnvironmentServerErrorSiteEnabled(environmentId: string, enabled: boolean, companySlug?: string): Promise<AdminSite>;
    getEnvironmentAlertRecipients(environmentId: string, companySlug?: string): Promise<AppEnvironmentAlertDestination>;
    setEnvironmentAlertRecipients(environmentId: string, memberUuids: string[], companySlug?: string): Promise<AppEnvironmentAlertDestination>;
    setEnvironmentErrorMessageCapture(environmentId: string, enabled: boolean, companySlug?: string): Promise<AppErrorMessageCaptureResponse>;
    listSiteMobileErrorKeys(siteUuid: string, companySlug?: string): Promise<MobileErrorKeyListResponse>;
    createSiteMobileErrorKey(siteUuid: string, request: MobileErrorKeyCreateRequest, companySlug?: string): Promise<MobileErrorKeyCreateResponse>;
    rotateSiteMobileErrorKey(siteUuid: string, keyUuid: string, request?: MobileErrorKeyRotateRequest, companySlug?: string): Promise<MobileErrorKeyRotateResponse>;
    setSiteMobileErrorKeyEnabled(siteUuid: string, keyUuid: string, enabled: boolean, companySlug?: string): Promise<MobileErrorKey>;
    revokeSiteMobileErrorKey(siteUuid: string, keyUuid: string, companySlug?: string): Promise<void>;
    setSiteMobileErrorIntakeEnabled(siteUuid: string, enabled: boolean, companySlug?: string): Promise<MobileErrorIntakeEnabledResponse>;
    listErrorSourceMaps(query?: ErrorSourceMapListQuery): Promise<ErrorSourceMapListResponse>;
    uploadErrorSourceMap(request: UploadErrorSourceMapRequest, companySlug?: string): Promise<ErrorSourceMapSummary>;
    deleteErrorSourceMap(sourceMapUuid: string, companySlug?: string): Promise<void>;
    deleteErrorSourceMapsByRelease(query: DeleteErrorSourceMapsByReleaseQuery): Promise<SourceMapReleaseDeleteResponse>;
    upsertReleaseCommit(request: ReleaseCommitRequest, companySlug?: string): Promise<ReleaseCommitSummary>;
    /** Reads the releases still in retention, with the commit each was built from. */
    getReleaseRetentionHorizon(companySlug?: string): Promise<ReleaseRetentionHorizon>;
    listErrorIssueExports(companySlug?: string): Promise<ErrorIssueExportListResponse>;
    createErrorIssueExport(request: ErrorIssueExportRequest, companySlug?: string): Promise<ErrorIssueExport>;
    getErrorIssueExport(exportUuid: string, companySlug?: string): Promise<ErrorIssueExport>;
    downloadErrorIssueExport(exportUuid: string, companySlug?: string, options?: RequestOptions): Promise<Uint8Array>;
}
export {};
