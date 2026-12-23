import type { RequestOptions } from "./index.js";

type AppHostingRequester = <T>(method: string, path: string, body?: unknown, options?: RequestOptions) => Promise<T>;

/** Problem codes app hosting answers with, beyond the generic ones. */
export const APP_HOSTING_PROBLEM_CODES = {
  /** A removal whose confirmation does not name the environment it removes; nothing was removed. */
  removalNotConfirmed: "removal_not_confirmed",
  /** A first declaration past the company's environment limit. */
  environmentLimitReached: "environment_limit_reached",
  /** An environment limit outside 0 to 100. */
  invalidLimit: "invalid_limit",
  /** An export of an app that has no database. */
  noDatabase: "no_database",
  /** Hosting's refusal of an export or download, in its words. */
  databaseExportRefused: "database_export_refused",
  /** A download of an export the app does not have. */
  databaseExportNotFound: "database_export_not_found",
  /** A log-history window longer than six hours. */
  logHistoryRangeTooLong: "log_history_range_too_long",
  /** A log-history window older than 30 days. */
  logHistoryTooOld: "log_history_too_old",
  /** Malformed start, end or limit parameters on a log-history request. */
  invalidLogHistoryRange: "invalid_log_history_range",
  /** A database restore without confirm: true. */
  databaseRestoreNotConfirmed: "database_restore_not_confirmed",
  /** Hosting's refusal of a database restore, in its words. */
  databaseRestoreRefused: "database_restore_refused",
  /** A read of a database restore the app does not have. */
  databaseRestoreNotFound: "database_restore_not_found",
  /** The app's environment has not been created yet. */
  notProvisioned: "not_provisioned",
  /** A malformed scheduled job key. */
  invalidScheduleKey: "invalid_schedule_key",
  /** A malformed scheduled job run name. */
  invalidScheduleRun: "invalid_schedule_run",
  /** An active conflicting run prevents queuing an immediate schedule run. */
  hostingConflict: "hosting_conflict",
  /** Org-database endpoints require database.perOrganisation = true in the declaration. */
  notPerOrganisationDatabase: "not_per_organisation_database",
  /** The organisation database is not yet provisioned for that operation. */
  orgDatabaseNotReady: "org_database_not_ready",
  /** A destructive org-database operation requires confirm: true. */
  confirmRequired: "confirm_required",
  /** The project environment has no declared bucket. */
  bucketNotDeclared: "bucket_not_declared",
  /** A bucket object restore without confirm: true. */
  bucketRestoreNotConfirmed: "bucket_restore_not_confirmed",
  /** A bucket object restore missing key or versionId. */
  invalidBucketRestoreRequest: "invalid_bucket_restore_request",
  /** The named object or version was not found in the bucket. */
  bucketObjectNotFound: "bucket_object_not_found",
  /** Malformed prefix, marker or limit parameters on a bucket version listing. */
  invalidBucketVersionQuery: "invalid_bucket_version_query",
  /** Hosting's refusal of a bucket object operation, in its words. */
  bucketOperationRefused: "bucket_operation_refused",
} as const;

export type AppHostingProblemCode = (typeof APP_HOSTING_PROBLEM_CODES)[keyof typeof APP_HOSTING_PROBLEM_CODES];

/** One company's project environment, which hosts the server-side app. */
export type AppHostingEnvironment = { companySlug: string; projectEnvironmentUuid: string };

/** CPU and memory requests and limits. A zero or omitted limit means none. */
export type AppHostingServerResources = {
  cpuRequestMillicores: number;
  cpuLimitMillicores?: number;
  memoryRequestMib: number;
  memoryLimitMib?: number;
};

/** One public (non-secret) environment value. */
export type AppHostingEnvVar = { name: string; value: string };

/** One secret environment value, by name only. Its value is written with setSecret. */
export type AppHostingSecretEnv = { name: string };

/** One declared secret's value. It is written once and never returned. */
export type AppHostingSecretValue = { value: string };

export type AppHostingPackageSize = "1x" | "2x" | "3x";

/** Named recurring job run from the app's release bundle with the server's environment. */
export type AppHostingSchedule = {
  key: string;
  command: string[];
  cron: string;
  timezone?: string;
  timeoutSeconds?: number;
};

/**
 * The app server, built from the selected repository. buildCommand builds the server in
 * sourceRoot; a compiled runtime's build must write the executable runCommand names. runCommand starts the server, run in
 * sourceRoot, the repository directory the build runs in (omitted for its root). systemPackages are
 * up to 16 unique operating system package names the build installs. secrets name values written
 * with setSecret; the server starts once every one has a value. DATABASE_URL, the S3_* names and
 * CUSTD_* names are reserved and may not appear in env or secrets.
 */
export type AppHostingServer = {
  repositorySelectionUuid: string;
  sourceRoot?: string;
  sourceExclude?: string[];
  buildCommand?: string[];
  runCommand: string[];
  runtime: "dotnet" | "go" | "laravel" | "node" | "python" | "ruby" | "rust";
  runtimeVersion?: string;
  packageSize?: AppHostingPackageSize;
  systemPackages?: string[];
  healthPath: string;
  env?: AppHostingEnvVar[];
  secrets?: AppHostingSecretEnv[];
  schedules?: AppHostingSchedule[];
  resources: AppHostingServerResources;
  port: number;
  /**
   * Up to 16 path prefixes on the app's own domain proxied to the server, such as "/api/" for
   * SPA + API or "/" for full SSR. Omitted means "/api/" with a static release, "/" without one.
   */
  routes?: string[];
};

/**
 * The app's PostgreSQL database. migrationCommand runs once per release, before it serves.
 * storageGib is the database server's data disk in whole GiB (1-1024); omitted means the server default of 2.
 */
export type AppHostingDatabase = {
  engine: "postgres";
  extensions?: string[];
  migrationCommand?: string[];
  perOrganisation?: boolean;
  storageGib?: number;
};

/** One managed NVMe storage volume mounted under /data/*. */
export type AppHostingStorageVolume = { key: string; mountPath: string; sizeMib: number };

export type AppHostingBucketVersioningMode = "off" | "enabled" | "suspended";

export type AppHostingBucketVersioningState = "not_configured" | "pending" | "applied" | "degraded" | "refused";

/** The environment's private bucket, sized in GiB, with optional object versioning and retention. */
export type AppHostingBucket = {
  packageGib: number;
  versioning?: AppHostingBucketVersioningMode;
  noncurrentRetentionDays?: number;
};

/** What the environment's server-side app needs. An omitted database or bucket is not provisioned. */
export type AppHostingDeclaration = {
  database?: AppHostingDatabase;
  bucket?: AppHostingBucket;
  storage?: AppHostingStorageVolume[];
  server: AppHostingServer;
};

export type AppHostingDeclarationResponse = { declaration: AppHostingDeclaration; revision: number };

export type AppHostingState = "provisioning" | "applying" | "ready" | "failed" | "removing" | "removed";

/** The app's one state with its reason, and what is declared, applied and deployed. */
export type AppHostingStatus = {
  nextAttemptAt?: string;
  observedAt?: string;
  state: AppHostingState;
  reasonCode?: string;
  reasonDetail?: string;
  sourceCommitSha?: string;
  /** The removal's receipt, once Hosting has accepted it; absent before then. */
  removal?: AppHostingRemovalReceipt;
  declaredRevision: number;
  appliedRevision: number;
  attempts: number;
  deployPending: boolean;
  removalRequested: boolean;
  running: boolean;
};

/**
 * What a removal's caller keeps: a reference to quote, when deleting the environment was approved,
 * and until when backups can still restore the data. After dataRecoverableUntil nothing remains.
 */
export type AppHostingRemovalReceipt = {
  deletionApprovedAt?: string;
  dataRecoverableUntil?: string;
  reference: string;
};

/** A platform operator's new limit for a company, 0 to 100. */
export type AppHostingEnvironmentLimitRequest = { limit: number };

/** One pool budget. A remaining dimension is negative when more is held than the recorded pool. */
export type AppHostingPoolBudget = { cpuRequestMillicores: number; memoryRequestMib: number; storageLimitMib: number };

/** Custd's Hosting capacity in units and what is left. Each is null when Hosting records no pool. */
export type AppHostingPool = {
  units: number | null;
  total: AppHostingPoolBudget | null;
  remaining: AppHostingPoolBudget | null;
};

/**
 * How many server-side app environments the company may hold and holds. Only a platform operator
 * sees hostingPool, or hostingPoolDetail when it could not be read.
 */
export type AppHostingEnvironmentLimit = {
  hostingPool?: AppHostingPool;
  hostingPoolDetail?: string;
  limit: number;
  used: number;
};

/** One export of the app's database: a dump the owner downloads before expiresAt. */
export type AppHostingDatabaseExport = {
  requestedAt?: string;
  completedAt?: string;
  expiresAt?: string;
  capturedAt?: string;
  sizeBytes?: number;
  failureReason?: string;
  sourceLabel?: string;
  id: string;
  status: string;
  format: string;
  restoreTool: string;
  downloadable: boolean;
  restorable?: boolean;
};

/** The app's database exports, newest first. */
export type AppHostingDatabaseExportList = { exports: AppHostingDatabaseExport[] };

/** A short-lived link to one export file. It hands over every row of the database: keep it out of logs. */
export type AppHostingDatabaseExportDownload = {
  expiresAt?: string;
  url: string;
  fileName: string;
  restoreTool: string;
};

/** One native backup capture that can be prepared as a restorable export. */
export type AppHostingDatabaseBackupSource = {
  capturedAt?: string;
  expiresAt?: string;
  id: string;
  label: string;
  format: string;
  restoreTool: string;
  scopeLabel: string;
};

/** The discovered backup captures and the state of their discovery. */
export type AppHostingDatabaseBackupSourceList = {
  failureReason?: string;
  status: string;
  sources: AppHostingDatabaseBackupSource[];
};

export type AppHostingLogEntry = { container: string; lines: string[] };

/** Recent container output. readable is false, with a detail, when it cannot be read yet. */
export type AppHostingLogs = { detail?: string; entries: AppHostingLogEntry[]; readable: boolean };

export type AppHostingDatabaseBackup = {
  state: string;
  lastSuccessAt?: string;
  detail?: string;
};

export type AppHostingDatabaseStatus = {
  backup?: AppHostingDatabaseBackup;
  retirementFailure?: string;
  name: string;
  engine: string;
  retirementStatus?: string;
  extensions: string[];
};

export type AppHostingLogHistoryQuery = {
  start?: string;
  end?: string;
  limit?: number;
};

/** Retained container output for one window. */
export type AppHostingLogHistory = {
  start: string;
  end: string;
  detail?: string;
  entries: AppHostingLogEntry[];
  excludedEntries: number;
  readable: boolean;
  truncated: boolean;
};

export type AppHostingDatabaseRestoreRequest = {
  exportId: string;
  confirm: boolean;
};

/** Status and phase of one database restore operation. */
export type AppHostingDatabaseRestore = {
  id: string;
  status: string;
  phase: string;
  isOpen: boolean;
  holdsWriters: boolean;
  requestedAt?: string;
  completedAt?: string;
  failure?: string;
};

export type AppHostingScheduleJob = {
  key: string;
  name: string;
  schedule: string;
  timezone: string;
  concurrencyPolicy: string;
  activeRuns: number;
  suspended: boolean;
  lastScheduledAt?: string;
  lastSucceededAt?: string;
};

export type AppHostingScheduleRun = {
  name: string;
  kind: string;
  status: string;
  command?: string;
  durationSeconds?: number;
  finishedAt?: string;
  image?: string;
  message?: string;
  observedAt?: string;
  processKey?: string;
  reason?: string;
  release?: string;
  retryOf?: string;
  revision?: string;
  scheduledAt?: string;
  startedAt?: string;
};

export type AppHostingScheduleJobs = {
  source: string;
  detail?: string;
  jobs: AppHostingScheduleJob[];
  runs: AppHostingScheduleRun[];
};

export type AppHostingScheduleRunLog = {
  source: string;
  output: string;
  name: string;
  detail?: string;
};

export type AppHostingScheduleRunAccepted = {
  scheduleKey: string;
  runToken: string;
  runName: string;
  message: string;
};

/** One bucket's declared and applied object versioning state. */
export type AppHostingBucketVersioningStatus = {
  mode: AppHostingBucketVersioningMode;
  noncurrentRetentionDays?: number;
  state: AppHostingBucketVersioningState;
  appliedMode?: AppHostingBucketVersioningMode;
  appliedRetentionDays?: number;
  appliedAt?: string;
  error?: string;
};

export type AppHostingBucketStatus = {
  usedBytes?: number;
  versioning?: AppHostingBucketVersioningStatus;
  name: string;
  status: string;
  statusMessage?: string;
  capacityBytes: number;
  usageStale: boolean;
};

export type AppHostingBucketVersionQuery = {
  prefix?: string;
  keyMarker?: string;
  versionIdMarker?: string;
  limit?: number;
};

/** One object version (or delete marker) in the environment's bucket. */
export type AppHostingBucketObjectVersion = {
  key: string;
  versionId: string;
  isLatest: boolean;
  isDeleteMarker: boolean;
  size: number;
  lastModified?: string;
  etag?: string;
};

/** A page of object versions in the environment's bucket. */
export type AppHostingBucketObjectVersionPage = {
  versions: AppHostingBucketObjectVersion[];
  nextKeyMarker?: string;
  nextVersionIdMarker?: string;
  truncated: boolean;
};

export type AppHostingBucketObjectRestoreRequest = {
  key: string;
  versionId: string;
  confirm: boolean;
};

/** The result of restoring a prior object version as the current object. */
export type AppHostingBucketObjectRestore = {
  key: string;
  sourceVersionId: string;
  restoredVersionId?: string;
  etag?: string;
  restoredAt?: string;
};

/** The environment's database and bucket, without credentials. */
export type AppHostingResourceStatus = { databases: AppHostingDatabaseStatus[]; buckets: AppHostingBucketStatus[] };

/** The Custd GitHub App install URL to open in a browser, and when it expires. */
export type AppHostingGitHubConnect = { expiresAt: string; installUrl: string };

/** What GitHub's redirect gave the callback page. Without an installation id, every one the installer can see is connected. */
export type AppHostingGitHubCallbackRequest = { state: string; code: string; installationId?: number };

export type AppHostingGitHubRepository = { fullName: string; defaultBranch: string; id: number; private: boolean };

/** One verified installation and the repositories the company may select from it. */
export type AppHostingGitHubCallbackInstallation = {
  accountLogin: string;
  repositories: AppHostingGitHubRepository[];
  installationId: number;
};

/** The first verified installation, and all of them: several can come back when the request named none. */
export type AppHostingGitHubCallback = AppHostingGitHubCallbackInstallation & {
  installations?: AppHostingGitHubCallbackInstallation[];
};

export type AppHostingGitHubRepositoryRequest = { installationId: number; repositoryId: number };

/** The environment's selected repository; a declaration names it by repositorySelectionUuid. */
export type AppHostingGitHubRepositorySelection = {
  repositorySelectionUuid: string;
  repositoryFullName: string;
  status: "active" | "suspended" | "removed";
  installationId: number;
  repositoryId: number;
};

/** The environment's repository: connected is false, with no repository, until one is selected. */
export type AppHostingSelectedRepository = { repository?: AppHostingGitHubRepositorySelection; connected: boolean };

/** One project environment's app at a glance. */
export type AppHostingEnvironmentSummary = {
  observedAt?: string;
  projectEnvironmentUuid: string;
  state: AppHostingState;
  reasonCode?: string;
  declaredRevision: number;
  appliedRevision: number;
  deployPending: boolean;
  removalRequested: boolean;
  running: boolean;
};

/** The company's server-side apps, ordered by project environment UUID. */
export type AppHostingEnvironmentList = { environments: AppHostingEnvironmentSummary[] };

export type AppHostingGitHubShownRepository = { fullName: string; id: number };

export type AppHostingGitHubInstallation = {
  status: "active" | "suspended" | "removed";
  accountLogin: string;
  repositories: AppHostingGitHubShownRepository[];
  installationId: number;
};

/** Whether the Custd GitHub App is configured, and each installation with the repositories its installer was shown. */
export type AppHostingGitHubConnection = { installations: AppHostingGitHubInstallation[]; configured: boolean };

/** The half of the app a domain serves. */
export type AppHostingDomainTarget = "pages" | "server";

export type AppHostingDomainRequest = { hostname: string; target: AppHostingDomainTarget };

/** One DNS record to add. */
export type AppHostingDomainRecord = { purpose: "ownership" | "routing"; type: string; name: string; value: string };

/**
 * One of the app's own domains, with the DNS records to add now. In `proof_needed`, `records` carries the
 * company domain's TXT record, which proves every name under it; it is empty when the record is not known until
 * the next check.
 */
export type AppHostingDomain = {
  id: string;
  hostname: string;
  target: AppHostingDomainTarget;
  state: "proof_needed" | "dns_pending" | "https_pending" | "ready" | "removing";
  records: AppHostingDomainRecord[];
  main: boolean;
  /** The company domain that covers the name, or the one to prove first. */
  companyDomain?: string;
};

/** The app's own domains, oldest first. */
export type AppHostingDomainList = { domains: AppHostingDomain[] };

/** A project environment's server-side app: declaration, deploys, removal, read-back and GitHub. */
export class AppHostingClient {
  constructor(private readonly request: AppHostingRequester) {}

  declare(
    env: AppHostingEnvironment,
    declaration: AppHostingDeclaration,
    options?: RequestOptions,
  ): Promise<AppHostingDeclarationResponse> {
    return this.request("PUT", `${appHostingPath(env)}/declaration`, declaration, options);
  }

  /** The company's server-side apps. */
  list(companySlug: string, options?: RequestOptions): Promise<AppHostingEnvironmentList> {
    return this.request("GET", appHostingCompanyPath(companySlug), undefined, options);
  }

  /** The company's GitHub connection, so a client without a browser callback can select a repository. */
  gitHub(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingGitHubConnection> {
    return this.request("GET", `${appHostingPath(env)}/github`, undefined, options);
  }

  /** The latest declared revision. */
  declaration(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingDeclarationResponse> {
    return this.request("GET", `${appHostingPath(env)}/declaration`, undefined, options);
  }

  /**
   * Writes the value of a secret the latest declaration names. The value goes to the app's secret
   * store and no call returns it. Accepted once the app's status is secrets_required or it runs its
   * latest declaration.
   */
  setSecret(env: AppHostingEnvironment, name: string, value: string, options?: RequestOptions): Promise<void> {
    const secret = name.trim();
    if (!secret) throw new Error("custd: app hosting secret needs a name");
    const body: AppHostingSecretValue = { value };
    return this.request("PUT", `${appHostingPath(env)}/secrets/${encodeURIComponent(secret)}`, body, options);
  }

  /**
   * Issues the app's server a new Custd credential and writes it into the server's reserved CUSTD_*
   * secrets; it is never returned. Calling it again rotates the credential. A machine credential
   * names the platform user it acts for with options.owningUserUuid.
   */
  giveServerCredential(env: AppHostingEnvironment, options?: RequestOptions): Promise<void> {
    return this.request("POST", `${appHostingPath(env)}/server-credential`, undefined, options);
  }

  /** Schedules a build of the selected repository's default branch. */
  deploy(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingStatus> {
    return this.request("POST", `${appHostingPath(env)}/deploys`, undefined, options);
  }

  /**
   * Schedules removal of the app server, database and bucket. confirm must name the project
   * environment's UUID again, so a caller names what it removes; any other value is refused with
   * removal_not_confirmed. The receipt arrives on a later status once Hosting accepts the removal.
   */
  remove(env: AppHostingEnvironment, confirm: string, options?: RequestOptions): Promise<AppHostingStatus> {
    const confirmation = confirm.trim();
    if (!confirmation)
      throw new Error("custd: app hosting removal needs the project environment UUID as its confirmation");
    return this.request(
      "DELETE",
      `${appHostingPath(env)}?confirm=${encodeURIComponent(confirmation)}`,
      undefined,
      options,
    );
  }

  /** How many server-side app environments the company may hold and holds. */
  environmentLimit(companySlug: string, options?: RequestOptions): Promise<AppHostingEnvironmentLimit> {
    return this.request("GET", appHostingLimitPath(companySlug), undefined, options);
  }

  /** Changes the company's limit. Only a Custd platform operator may. */
  setEnvironmentLimit(
    companySlug: string,
    input: AppHostingEnvironmentLimitRequest,
    options?: RequestOptions,
  ): Promise<AppHostingEnvironmentLimit> {
    return this.request("PUT", appHostingLimitPath(companySlug), input, options);
  }

  /**
   * Asks for an export of the app's live database, as the owner does before removal. Name a backup
   * source's id to export that backup instead.
   */
  requestDatabaseExport(
    env: AppHostingEnvironment,
    options?: RequestOptions,
    sourceId?: string,
  ): Promise<AppHostingDatabaseExport> {
    return this.request(
      "POST",
      `${appHostingPath(env)}/database-exports`,
      sourceId ? { sourceId } : undefined,
      options,
    );
  }

  /** The app's database exports, without links. */
  databaseExports(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingDatabaseExportList> {
    return this.request("GET", `${appHostingPath(env)}/database-exports`, undefined, options);
  }

  /** A short-lived link to one finished export. */
  downloadDatabaseExport(
    env: AppHostingEnvironment,
    exportId: string,
    options?: RequestOptions,
  ): Promise<AppHostingDatabaseExportDownload> {
    const id = exportId.trim();
    if (!id) throw new Error("custd: app hosting export download needs an export id");
    return this.request(
      "POST",
      `${appHostingPath(env)}/database-exports/${encodeURIComponent(id)}/download`,
      undefined,
      options,
    );
  }

  /** Lists the database's native backup captures that may be prepared as restorable exports. */
  listAppHostingDatabaseBackupSources(
    env: AppHostingEnvironment,
    options?: RequestOptions,
  ): Promise<AppHostingDatabaseBackupSourceList> {
    return this.request("GET", `${appHostingPath(env)}/database-backup-sources`, undefined, options);
  }

  /** Asks Hosting to discover the database's backup captures again. */
  refreshAppHostingDatabaseBackupSources(
    env: AppHostingEnvironment,
    options?: RequestOptions,
  ): Promise<AppHostingDatabaseBackupSourceList> {
    return this.request("POST", `${appHostingPath(env)}/database-backup-sources/refresh`, undefined, options);
  }

  /** The app's own domains. */
  domains(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingDomainList> {
    return this.request("GET", `${appHostingPath(env)}/domains`, undefined, options);
  }

  /**
   * Adds a domain. A name a proven company domain covers goes straight on to its routing records; otherwise it
   * returns the company domain's TXT record, which proves every name under it.
   */
  addDomain(
    env: AppHostingEnvironment,
    input: AppHostingDomainRequest,
    options?: RequestOptions,
  ): Promise<AppHostingDomain> {
    return this.request("POST", `${appHostingPath(env)}/domains`, input, options);
  }

  /** Checks a domain's DNS. Call it after each DNS change. */
  checkDomain(env: AppHostingEnvironment, domainId: string, options?: RequestOptions): Promise<AppHostingDomain> {
    return this.request("POST", `${appHostingDomainPath(env, domainId)}/check`, undefined, options);
  }

  /** Makes a ready domain the server's main address. */
  makeDomainMain(env: AppHostingEnvironment, domainId: string, options?: RequestOptions): Promise<AppHostingDomain> {
    return this.request("POST", `${appHostingDomainPath(env, domainId)}/main`, undefined, options);
  }

  /** Stops sign-in on the domain at once and starts removing it. */
  removeDomain(env: AppHostingEnvironment, domainId: string, options?: RequestOptions): Promise<void> {
    return this.request("DELETE", appHostingDomainPath(env, domainId), undefined, options);
  }

  status(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingStatus> {
    return this.request("GET", `${appHostingPath(env)}/status`, undefined, options);
  }

  logs(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingLogs> {
    return this.request("GET", `${appHostingPath(env)}/logs`, undefined, options);
  }

  resources(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingResourceStatus> {
    return this.request("GET", `${appHostingPath(env)}/resources`, undefined, options);
  }

  /** Starts connecting GitHub; open installUrl in a browser. */
  connectGitHub(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingGitHubConnect> {
    return this.request("POST", `${appHostingPath(env)}/github/connect`, undefined, options);
  }

  /** Finishes a connection the same principal started, with what GitHub's redirect gave. */
  completeGitHub(
    env: AppHostingEnvironment,
    input: AppHostingGitHubCallbackRequest,
    options?: RequestOptions,
  ): Promise<AppHostingGitHubCallback> {
    return this.request("POST", `${appHostingPath(env)}/github/callback`, input, options);
  }

  /** The environment's selected repository. */
  repository(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingSelectedRepository> {
    return this.request("GET", `${appHostingPath(env)}/github/repository`, undefined, options);
  }

  selectRepository(
    env: AppHostingEnvironment,
    input: AppHostingGitHubRepositoryRequest,
    options?: RequestOptions,
  ): Promise<AppHostingGitHubRepositorySelection> {
    return this.request("POST", `${appHostingPath(env)}/github/repository`, input, options);
  }

  /** Retained container log lines for one window. */
  getAppHostingLogHistory(
    env: AppHostingEnvironment,
    query: AppHostingLogHistoryQuery = {},
    options?: RequestOptions,
  ): Promise<AppHostingLogHistory> {
    const params = new URLSearchParams();
    if (query.start !== undefined && query.start.trim() !== "") params.set("start", query.start.trim());
    if (query.end !== undefined && query.end.trim() !== "") params.set("end", query.end.trim());
    if (query.limit !== undefined && query.limit > 0) params.set("limit", String(query.limit));
    const encoded = params.toString();
    const suffix = encoded ? `/log-history?${encoded}` : "/log-history";
    return this.request("GET", `${appHostingPath(env)}${suffix}`, undefined, options);
  }

  /** Overwrites the app's live database from one finished export; confirm must be true. */
  requestAppHostingDatabaseRestore(
    env: AppHostingEnvironment,
    input: AppHostingDatabaseRestoreRequest,
    options?: RequestOptions,
  ): Promise<AppHostingDatabaseRestore> {
    const exportId = input.exportId.trim();
    if (!exportId) throw new Error("custd: app hosting database restore needs an export id");
    return this.request(
      "POST",
      `${appHostingPath(env)}/database-restores`,
      { exportId, confirm: input.confirm },
      options,
    );
  }

  /** Reads one database restore operation's status and phase. */
  getAppHostingDatabaseRestore(
    env: AppHostingEnvironment,
    restoreId: string,
    options?: RequestOptions,
  ): Promise<AppHostingDatabaseRestore> {
    const id = restoreId.trim();
    if (!id) throw new Error("custd: app hosting database restore needs a restore id");
    return this.request(
      "GET",
      `${appHostingPath(env)}/database-restores/${encodeURIComponent(id)}`,
      undefined,
      options,
    );
  }

  /** Lists each declared scheduled job's current state and recent runs. */
  listAppHostingSchedules(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingScheduleJobs> {
    return this.request("GET", `${appHostingPath(env)}/schedules`, undefined, options);
  }

  /** Reads one scheduled job run's container output on demand. */
  getAppHostingScheduleRunLog(
    env: AppHostingEnvironment,
    runName: string,
    options?: RequestOptions,
  ): Promise<AppHostingScheduleRunLog> {
    const name = runName.trim();
    if (!name) throw new Error("custd: app hosting schedule run log needs a run name");
    return this.request(
      "GET",
      `${appHostingPath(env)}/schedules/runs/${encodeURIComponent(name)}/log`,
      undefined,
      options,
    );
  }

  /** Pauses future scheduled runs of one declared job. */
  pauseAppHostingSchedule(env: AppHostingEnvironment, key: string, options?: RequestOptions): Promise<void> {
    return this.request("POST", `${appHostingSchedulePath(env, key)}/pause`, undefined, options);
  }

  /** Resumes future scheduled runs of one paused declared job. */
  resumeAppHostingSchedule(env: AppHostingEnvironment, key: string, options?: RequestOptions): Promise<void> {
    return this.request("POST", `${appHostingSchedulePath(env, key)}/resume`, undefined, options);
  }

  /** Queues an immediate run of one declared job. */
  runAppHostingScheduleNow(
    env: AppHostingEnvironment,
    key: string,
    options?: RequestOptions,
  ): Promise<AppHostingScheduleRunAccepted> {
    return this.request("POST", `${appHostingSchedulePath(env, key)}/run`, undefined, options);
  }

  /** Lists every per-organisation PostgreSQL database in the project environment. */
  listAppHostingOrgDatabases(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingOrgDatabaseList> {
    return this.request("GET", `${appHostingPath(env)}/org-databases`, undefined, options);
  }

  /** Provisions and migrates one organisation's dedicated PostgreSQL database. */
  ensureAppHostingOrgDatabase(
    env: AppHostingEnvironment,
    organisationUuid: string,
    options?: RequestOptions,
  ): Promise<AppHostingOrgDatabase> {
    const org = requireOrgDatabaseUuid(organisationUuid);
    return this.request("POST", `${appHostingPath(env)}/org-databases`, { organisationUuid: org }, options);
  }

  /** Returns one organisation database with live traffic readiness. */
  getAppHostingOrgDatabase(
    env: AppHostingEnvironment,
    organisationUuid: string,
    options?: RequestOptions,
  ): Promise<AppHostingOrgDatabase> {
    const org = requireOrgDatabaseUuid(organisationUuid);
    return this.request("GET", `${appHostingPath(env)}/org-databases/${encodeURIComponent(org)}`, undefined, options);
  }

  /** Runs database migrations across active organisation databases. */
  startAppHostingOrgDatabaseFleetMigration(
    env: AppHostingEnvironment,
    releaseVersion?: string,
    options?: RequestOptions,
  ): Promise<AppHostingFleetMigration> {
    const rel = releaseVersion?.trim();
    return this.request(
      "POST",
      `${appHostingPath(env)}/org-databases/migrate`,
      rel ? { releaseVersion: rel } : {},
      options,
    );
  }

  /** Reads a tracked fleet migration and its target statuses. */
  getAppHostingOrgDatabaseFleetMigration(
    env: AppHostingEnvironment,
    migrationUuid: string,
    options?: RequestOptions,
  ): Promise<AppHostingFleetMigration> {
    const mig = requireOrgMigrationUuid(migrationUuid);
    return this.request(
      "GET",
      `${appHostingPath(env)}/org-databases/migrations/${encodeURIComponent(mig)}`,
      undefined,
      options,
    );
  }

  /** Retries only failed or incomplete targets in a fleet migration. */
  retryAppHostingOrgDatabaseFleetMigration(
    env: AppHostingEnvironment,
    migrationUuid: string,
    options?: RequestOptions,
  ): Promise<AppHostingFleetMigration> {
    const mig = requireOrgMigrationUuid(migrationUuid);
    return this.request(
      "POST",
      `${appHostingPath(env)}/org-databases/migrations/${encodeURIComponent(mig)}/retry`,
      undefined,
      options,
    );
  }

  /** Triggers a scoped PITR restore of a single organisation database. */
  restoreAppHostingOrgDatabase(
    env: AppHostingEnvironment,
    organisationUuid: string,
    request: AppHostingOrgDatabaseRestoreRequest,
    options?: RequestOptions,
  ): Promise<AppHostingScopedDatabaseRestore> {
    const org = requireOrgDatabaseUuid(organisationUuid);
    return this.request(
      "POST",
      `${appHostingPath(env)}/org-databases/${encodeURIComponent(org)}/restore`,
      request,
      options,
    );
  }

  /** Schedules one organisation database for Hosting retirement after retention. */
  retireAppHostingOrgDatabase(
    env: AppHostingEnvironment,
    organisationUuid: string,
    request: AppHostingOrgDatabaseRetireRequest,
    options?: RequestOptions,
  ): Promise<AppHostingOrgDatabase> {
    const org = requireOrgDatabaseUuid(organisationUuid);
    return this.request(
      "POST",
      `${appHostingPath(env)}/org-databases/${encodeURIComponent(org)}/retire`,
      request,
      options,
    );
  }

  /** Lists object versions in the project environment's private bucket. */
  listAppHostingBucketVersions(
    env: AppHostingEnvironment,
    query: AppHostingBucketVersionQuery = {},
    options?: RequestOptions,
  ): Promise<AppHostingBucketObjectVersionPage> {
    if (query.limit !== undefined && query.limit < 0) {
      throw new Error("custd: app hosting bucket version limit must be positive");
    }
    const params = new URLSearchParams();
    if (query.prefix !== undefined && query.prefix !== "") params.set("prefix", query.prefix);
    if (query.keyMarker !== undefined && query.keyMarker !== "") params.set("keyMarker", query.keyMarker);
    if (query.versionIdMarker !== undefined && query.versionIdMarker !== "") {
      params.set("versionIdMarker", query.versionIdMarker);
    }
    if (query.limit !== undefined && query.limit > 0) params.set("limit", String(query.limit));
    const encoded = params.toString();
    const suffix = encoded ? `/bucket/versions?${encoded}` : "/bucket/versions";
    return this.request("GET", `${appHostingPath(env)}${suffix}`, undefined, options);
  }

  /** Restores a prior version of a bucket object as the current object; confirm must be true. */
  restoreAppHostingBucketObject(
    env: AppHostingEnvironment,
    input: AppHostingBucketObjectRestoreRequest,
    options?: RequestOptions,
  ): Promise<AppHostingBucketObjectRestore> {
    const key = input.key.trim();
    if (!key) throw new Error("custd: app hosting bucket object restore needs a key");
    const versionId = input.versionId.trim();
    if (!versionId) throw new Error("custd: app hosting bucket object restore needs a version id");
    return this.request(
      "POST",
      `${appHostingPath(env)}/bucket/restore`,
      { key, versionId, confirm: input.confirm },
      options,
    );
  }
}

export type AppHostingOrgDatabase = {
  companyUuid: string;
  projectEnvironmentUuid: string;
  organisationUuid: string;
  databaseKey: string;
  hostingDatabaseUuid?: string;
  state: string;
  readyForTraffic: boolean;
  currentRelease: string;
  targetRelease: string;
  lastMigrationRunName?: string;
  lastMigrationExitCode?: number;
  failureReason?: string;
  retiredAt?: string;
  dropAfter?: string;
  createdAt: string;
  updatedAt: string;
};

export type AppHostingOrgDatabaseList = { orgDatabases: AppHostingOrgDatabase[] };

export type AppHostingFleetMigrationTarget = {
  migrationUuid: string;
  organisationUuid: string;
  databaseKey: string;
  state: string;
  hostingRunName?: string;
  exitCode?: number;
  failureReason?: string;
  updatedAt: string;
};

export type AppHostingFleetMigration = {
  migrationUuid: string;
  companyUuid: string;
  projectEnvironmentUuid: string;
  releaseVersion: string;
  state: string;
  totalCount: number;
  completedCount: number;
  failedCount: number;
  startedAt: string;
  completedAt?: string;
  updatedAt: string;
  targets: AppHostingFleetMigrationTarget[];
};

export type AppHostingOrgDatabaseRestoreRequest = { recoveryTargetTime?: string; confirm: boolean };

export type AppHostingScopedDatabaseRestore = {
  uuid: string;
  databaseUuid: string;
  status: string;
  phase: string;
  /** Null unless the restore failed. */
  failureReason: string | null;
  requestedAt: string;
  /** Null until the restore ends. */
  completedAt: string | null;
};

export type AppHostingOrgDatabaseRetireRequest = { retainDays?: number; confirm: boolean };

function requireOrgDatabaseUuid(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) throw new Error("custd: org database needs an organisation uuid");
  return trimmed;
}

function requireOrgMigrationUuid(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) throw new Error("custd: org database fleet migration needs a migration uuid");
  return trimmed;
}

function appHostingCompanyPath(companySlug: string): string {
  const company = companySlug.trim();
  if (!company) throw new Error("custd: app hosting needs a company slug");
  return `/app-hosting/companies/${encodeURIComponent(company)}/environments`;
}

function appHostingLimitPath(companySlug: string): string {
  const company = companySlug.trim();
  if (!company) throw new Error("custd: app hosting needs a company slug");
  return `/app-hosting/companies/${encodeURIComponent(company)}/environment-limit`;
}

function appHostingDomainPath(env: AppHostingEnvironment, domainId: string): string {
  const id = domainId.trim();
  if (!id) throw new Error("custd: app hosting domain needs an id");
  return `${appHostingPath(env)}/domains/${encodeURIComponent(id)}`;
}

function appHostingSchedulePath(env: AppHostingEnvironment, key: string): string {
  const trimmed = key.trim();
  if (!trimmed) throw new Error("custd: app hosting schedule needs a key");
  return `${appHostingPath(env)}/schedules/${encodeURIComponent(trimmed)}`;
}

function appHostingPath(env: AppHostingEnvironment): string {
  const company = env.companySlug.trim();
  const environment = env.projectEnvironmentUuid.trim();
  if (!company || !environment) {
    throw new Error("custd: app hosting needs a company slug and a project environment UUID");
  }
  return `${appHostingCompanyPath(company)}/${encodeURIComponent(environment)}`;
}
