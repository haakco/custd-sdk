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

export type ErrorIssueListResponse = { issues: ErrorIssue[]; openCount: number; nextCursor?: string };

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

export type ErrorIssueStateRequest = { state: ErrorIssueState };

export type SiteAppEnvironmentLinkRequest = { environmentId: string | null };

export type ErrorMessageCaptureRequest = { enabled: boolean };

export type ServerErrorSiteEnabledRequest = { enabled: boolean };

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

export type AppLinkSuggestionsResponse = { suggestions: AppLinkSuggestion[] };

export type ErrorAlertMember = {
  userUuid: string;
  name: string;
  email: string;
};

export type AppEnvironmentAlertDestination = {
  environmentId: string;
  recipients: ErrorAlertMember[];
};

export type AppErrorMessageCaptureResponse = { updatedCount: number };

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
export type ErrorSourceMapListResponse = { sourceMaps: ErrorSourceMapSummary[]; truncated: boolean };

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

export type SourceMapReleaseDeleteResponse = { deletedCount: number };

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
export type ReleaseRetentionHorizon = { releases: ReleaseCommitSummary[] };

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

export type ErrorIssueExportListResponse = { exports: ErrorIssueExport[] };

export type ErrorIssueExportRequest = {
  format: ErrorIssueExportFormat;
  appEnvironmentId?: string;
};

type Wire<T, K extends keyof T> = Omit<T, K> & { [P in K]?: T[P] | null };
type WireFrame = Wire<ErrorIssueFrame, "preContext" | "postContext">;
type WireException = Omit<ErrorIssueException, "frames"> & { frames?: WireFrame[] | null };
type WireEvent = Omit<ErrorIssueEvent, "exceptions"> & { exceptions: WireException[] | null };
type WireIssue = Omit<
  Wire<ErrorIssue, "environments" | "appEnvironmentId" | "appName" | "environmentName">,
  "affectedUsers"
> & { affectedUsers?: number | null };
type WireSite = Wire<AdminSite, "allowedOrigins" | "allowedEnvironments"> & { writeKey?: unknown };
type WireSuggestion = Omit<AppLinkSuggestion, "candidates"> & { candidates?: AppLinkCandidate[] | null };

export class ErrorIssueAdminClient {
  private readonly adminRequest: NonAdminRequester;

  constructor(
    private readonly request: NonAdminRequester,
    adminRequest?: NonAdminRequester,
    private readonly download?: BinaryDownloader,
  ) {
    this.adminRequest =
      adminRequest ?? ((method, path, body, options) => request(method, `/admin${path}`, body, options));
  }

  async list(query: ErrorIssueListQuery = {}): Promise<ErrorIssueListResponse> {
    const search = encodeQuery(query);
    const response = await this.request<Omit<ErrorIssueListResponse, "issues"> & { issues: WireIssue[] | null }>(
      "GET",
      search ? `/error-issues?${search}` : "/error-issues",
    );
    return { ...response, issues: (response.issues ?? []).map(issue) };
  }

  async get(issueUuid: string, companySlug?: string): Promise<ErrorIssueDetail> {
    const detail = await this.request<
      Omit<ErrorIssueDetail, "issue" | "latestEvent"> & { issue: WireIssue; latestEvent: WireEvent }
    >("GET", scoped(issuePath(issueUuid), companySlug));
    return {
      ...detail,
      issue: issue(detail.issue),
      latestEvent: event(detail.latestEvent),
    };
  }

  async setState(issueUuid: string, state: ErrorIssueState, companySlug?: string): Promise<ErrorIssue> {
    const body: ErrorIssueStateRequest = { state };
    return issue(await this.request<WireIssue>("POST", scoped(`${issuePath(issueUuid)}/state`, companySlug), body));
  }

  async setSiteAppEnvironment(
    siteUuid: string,
    environmentId: string | null,
    companySlug?: string,
  ): Promise<AdminSite> {
    const body: SiteAppEnvironmentLinkRequest = { environmentId };
    return normalizeSite(
      await this.request<WireSite>("PUT", scoped(`${sitePath(siteUuid)}/app-environment`, companySlug), body),
    );
  }

  async listSiteAppLinkSuggestions(companySlug?: string): Promise<AppLinkSuggestionsResponse> {
    const response = await this.request<{ suggestions?: WireSuggestion[] | null }>(
      "GET",
      scoped("/sites/app-link-suggestions", companySlug),
    );
    return {
      suggestions: (response.suggestions ?? []).map((entry) => ({
        ...entry,
        candidates: entry.candidates ?? [],
      })),
    };
  }

  async setSiteErrorMessageCapture(siteUuid: string, enabled: boolean, companySlug?: string): Promise<AdminSite> {
    const body: ErrorMessageCaptureRequest = { enabled };
    return normalizeSite(
      await this.request<WireSite>("PUT", scoped(`${sitePath(siteUuid)}/error-message-capture`, companySlug), body),
    );
  }

  async ensureEnvironmentServerErrorSite(
    environmentId: string,
    companySlug?: string,
  ): Promise<ServerErrorSiteResponse> {
    const response = await this.adminRequest<Omit<ServerErrorSiteResponse, "site"> & { site: WireSite }>(
      "POST",
      scoped(`${environmentPath(environmentId)}/server-error-site`, companySlug),
    );
    return { ...response, site: normalizeSite(response.site) };
  }

  rotateEnvironmentServerErrorSiteKey(environmentId: string, companySlug?: string): Promise<AdminSiteWriteKeyResponse> {
    return this.adminRequest<AdminSiteWriteKeyResponse>(
      "POST",
      scoped(`${environmentPath(environmentId)}/server-error-site/rotate-key`, companySlug),
    );
  }

  async setEnvironmentServerErrorSiteEnabled(
    environmentId: string,
    enabled: boolean,
    companySlug?: string,
  ): Promise<AdminSite> {
    const body: ServerErrorSiteEnabledRequest = { enabled };
    return normalizeSite(
      await this.adminRequest<WireSite>(
        "PUT",
        scoped(`${environmentPath(environmentId)}/server-error-site/enabled`, companySlug),
        body,
      ),
    );
  }

  async getEnvironmentAlertRecipients(
    environmentId: string,
    companySlug?: string,
  ): Promise<AppEnvironmentAlertDestination> {
    const response = await this.adminRequest<{ environmentId: string; recipients?: ErrorAlertMember[] | null }>(
      "GET",
      scoped(`${environmentPath(environmentId)}/alert-recipients`, companySlug),
    );
    return { ...response, recipients: response.recipients ?? [] };
  }

  async setEnvironmentAlertRecipients(
    environmentId: string,
    memberUuids: string[],
    companySlug?: string,
  ): Promise<AppEnvironmentAlertDestination> {
    const response = await this.adminRequest<{ environmentId: string; recipients?: ErrorAlertMember[] | null }>(
      "PUT",
      scoped(`${environmentPath(environmentId)}/alert-recipients`, companySlug),
      { memberUuids },
    );
    return { ...response, recipients: response.recipients ?? [] };
  }

  setEnvironmentErrorMessageCapture(
    environmentId: string,
    enabled: boolean,
    companySlug?: string,
  ): Promise<AppErrorMessageCaptureResponse> {
    const body: ErrorMessageCaptureRequest = { enabled };
    return this.adminRequest<AppErrorMessageCaptureResponse>(
      "PUT",
      scoped(`${environmentPath(environmentId)}/error-message-capture`, companySlug),
      body,
    );
  }

  async listSiteMobileErrorKeys(siteUuid: string, companySlug?: string): Promise<MobileErrorKeyListResponse> {
    const response = await this.request<{ keys?: MobileErrorKey[] | null; mobileErrorIntakeEnabled: boolean }>(
      "GET",
      scoped(`${sitePath(siteUuid)}/mobile-error-keys`, companySlug),
    );
    return {
      keys: response.keys ?? [],
      mobileErrorIntakeEnabled: response.mobileErrorIntakeEnabled,
    };
  }

  createSiteMobileErrorKey(
    siteUuid: string,
    request: MobileErrorKeyCreateRequest,
    companySlug?: string,
  ): Promise<MobileErrorKeyCreateResponse> {
    return this.request<MobileErrorKeyCreateResponse>(
      "POST",
      scoped(`${sitePath(siteUuid)}/mobile-error-keys`, companySlug),
      request,
    );
  }

  rotateSiteMobileErrorKey(
    siteUuid: string,
    keyUuid: string,
    request: MobileErrorKeyRotateRequest = {},
    companySlug?: string,
  ): Promise<MobileErrorKeyRotateResponse> {
    if (
      request.overlapHours !== undefined &&
      (!Number.isInteger(request.overlapHours) || request.overlapHours < 0 || request.overlapHours > 168)
    ) {
      throw new Error("custd: overlapHours must be an integer between 0 and 168");
    }
    const body: MobileErrorKeyRotateRequest =
      request.overlapHours === undefined ? {} : { overlapHours: request.overlapHours };
    return this.request<MobileErrorKeyRotateResponse>(
      "POST",
      scoped(`${mobileErrorKeyPath(siteUuid, keyUuid)}/rotate`, companySlug),
      body,
    );
  }

  setSiteMobileErrorKeyEnabled(
    siteUuid: string,
    keyUuid: string,
    enabled: boolean,
    companySlug?: string,
  ): Promise<MobileErrorKey> {
    const body: MobileErrorKeyEnabledRequest = { enabled };
    return this.request<MobileErrorKey>(
      "PUT",
      scoped(`${mobileErrorKeyPath(siteUuid, keyUuid)}/enabled`, companySlug),
      body,
    );
  }

  revokeSiteMobileErrorKey(siteUuid: string, keyUuid: string, companySlug?: string): Promise<void> {
    return this.request<void>("DELETE", scoped(mobileErrorKeyPath(siteUuid, keyUuid), companySlug));
  }

  setSiteMobileErrorIntakeEnabled(
    siteUuid: string,
    enabled: boolean,
    companySlug?: string,
  ): Promise<MobileErrorIntakeEnabledResponse> {
    const body: MobileErrorIntakeEnabledRequest = { enabled };
    return this.request<MobileErrorIntakeEnabledResponse>(
      "PUT",
      scoped(`${sitePath(siteUuid)}/mobile-error-intake`, companySlug),
      body,
    );
  }

  async listErrorSourceMaps(query: ErrorSourceMapListQuery = {}): Promise<ErrorSourceMapListResponse> {
    const search = encodeQuery(query);
    const response = await this.request<Wire<ErrorSourceMapListResponse, "sourceMaps">>(
      "GET",
      search ? `/error-sourcemaps?${search}` : "/error-sourcemaps",
    );
    return { ...response, sourceMaps: response.sourceMaps ?? [] };
  }

  uploadErrorSourceMap(request: UploadErrorSourceMapRequest, companySlug?: string): Promise<ErrorSourceMapSummary> {
    return this.request<ErrorSourceMapSummary>("POST", scoped("/error-sourcemaps", companySlug), request);
  }

  deleteErrorSourceMap(sourceMapUuid: string, companySlug?: string): Promise<void> {
    return this.request<void>("DELETE", scoped(`/error-sourcemaps/${encodeURIComponent(sourceMapUuid)}`, companySlug));
  }

  deleteErrorSourceMapsByRelease(query: DeleteErrorSourceMapsByReleaseQuery): Promise<SourceMapReleaseDeleteResponse> {
    return this.request<SourceMapReleaseDeleteResponse>("DELETE", `/error-sourcemaps/releases?${encodeQuery(query)}`);
  }

  upsertReleaseCommit(request: ReleaseCommitRequest, companySlug?: string): Promise<ReleaseCommitSummary> {
    return this.request<ReleaseCommitSummary>("POST", scoped("/releases/commits", companySlug), request);
  }

  /** Reads the releases still in retention, with the commit each was built from. */
  getReleaseRetentionHorizon(companySlug?: string): Promise<ReleaseRetentionHorizon> {
    return this.request<ReleaseRetentionHorizon>("GET", scoped("/releases/retention-horizon", companySlug));
  }

  async listErrorIssueExports(companySlug?: string): Promise<ErrorIssueExportListResponse> {
    const response = await this.request<{ exports?: ErrorIssueExport[] | null }>(
      "GET",
      scoped("/error-issues/exports", companySlug),
    );
    return { exports: response.exports ?? [] };
  }

  createErrorIssueExport(request: ErrorIssueExportRequest, companySlug?: string): Promise<ErrorIssueExport> {
    return this.request<ErrorIssueExport>("POST", scoped("/error-issues/exports", companySlug), request);
  }

  getErrorIssueExport(exportUuid: string, companySlug?: string): Promise<ErrorIssueExport> {
    return this.request<ErrorIssueExport>("GET", scoped(exportPath(exportUuid), companySlug));
  }

  downloadErrorIssueExport(exportUuid: string, companySlug?: string, options?: RequestOptions): Promise<Uint8Array> {
    if (!this.download) {
      throw new Error("custd: binary download requester is not configured");
    }
    return this.download(scoped(`${exportPath(exportUuid)}/download`, companySlug), options);
  }
}

function issue(wire: WireIssue): ErrorIssue {
  return {
    ...wire,
    environments: wire.environments ?? [],
    appEnvironmentId: wire.appEnvironmentId ?? undefined,
    appName: wire.appName ?? undefined,
    environmentName: wire.environmentName ?? undefined,
    affectedUsers: wire.affectedUsers ?? 0,
  };
}

function event(wire: WireEvent): ErrorIssueEvent {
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

function normalizeSite(wire: WireSite): AdminSite {
  const { writeKey: _writeKey, ...safeSite } = wire;
  return {
    ...safeSite,
    allowedOrigins: wire.allowedOrigins ?? [],
    allowedEnvironments: wire.allowedEnvironments ?? [],
  };
}

function encodeQuery(query: Record<string, string | number | undefined>): string {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") params.set(name, String(value));
  }
  return params.toString();
}

function issuePath(issueUuid: string): string {
  return `/error-issues/${encodeURIComponent(issueUuid)}`;
}

function exportPath(exportUuid: string): string {
  return `/error-issues/exports/${encodeURIComponent(exportUuid)}`;
}

function sitePath(siteUuid: string): string {
  return `/sites/${encodeURIComponent(siteUuid)}`;
}

function mobileErrorKeyPath(siteUuid: string, keyUuid: string): string {
  return `${sitePath(siteUuid)}/mobile-error-keys/${encodeURIComponent(keyUuid)}`;
}

function environmentPath(environmentId: string): string {
  return `/environments/${encodeURIComponent(environmentId)}`;
}

function scoped(path: string, companySlug?: string): string {
  return companySlug ? `${path}?companySlug=${encodeURIComponent(companySlug)}` : path;
}
