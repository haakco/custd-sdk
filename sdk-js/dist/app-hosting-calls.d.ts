import { type ApiRequester, type RequestOptions } from "./request.js";
import type { ResourceUsageLive, ResourceUsageRange, ResourceUsageReport, ResourceUsageSpeed } from "./shared-types.js";
/** App hosting backup source. */
export type AppHostingDatabaseBackupSource = {
    id: string;
    label: string;
    format: string;
    restoreTool: string;
    scopeLabel: string;
    capturedAt?: string;
    expiresAt?: string;
};
/** App hosting backup source list. */
export type AppHostingDatabaseBackupSourceList = {
    status: string;
    sources: AppHostingDatabaseBackupSource[];
    failureReason?: string;
};
/** App hosting bucket. */
export type AppHostingBucket = {
    packageGib: number;
    /** 1 to 365. */
    noncurrentRetentionDays?: number;
    /** Versioning mode; empty keeps current. */
    versioning?: AppHostingBucketVersioningMode;
};
/** App hosting bucket object restore. */
export type AppHostingBucketObjectRestore = {
    key: string;
    sourceVersionId: string;
    etag?: string;
    restoredAt?: string;
    restoredVersionId?: string;
};
/** App hosting bucket object restore request. */
export type AppHostingBucketObjectRestoreRequest = {
    /** Object key in the bucket to restore. At least 1 character. */
    key: string;
    /** Version ID to restore as the current object. At least 1 character. */
    versionId: string;
    /** Must be true; restoring overwrites the current object with the selected version. */
    confirm: boolean;
};
/** App hosting bucket object version. */
export type AppHostingBucketObjectVersion = {
    key: string;
    versionId: string;
    size: number;
    isLatest: boolean;
    isDeleteMarker: boolean;
    etag?: string;
    lastModified?: string;
};
/** App hosting bucket object version page. */
export type AppHostingBucketObjectVersionPage = {
    versions: AppHostingBucketObjectVersion[];
    truncated: boolean;
    nextKeyMarker?: string;
    nextVersionIdMarker?: string;
};
/** App hosting bucket status. */
export type AppHostingBucketStatus = {
    name: string;
    status: string;
    capacityBytes: number;
    usageStale: boolean;
    statusMessage?: string;
    usedBytes?: number;
    versioning?: AppHostingBucketVersioningStatus;
};
/** Versioning mode; empty keeps current. */
export type AppHostingBucketVersioningMode = "off" | "enabled" | "suspended";
/** App hosting bucket versioning status. */
export type AppHostingBucketVersioningStatus = {
    mode: string;
    state: string;
    appliedAt?: string;
    appliedMode?: string;
    appliedRetentionDays?: number;
    error?: string;
    noncurrentRetentionDays?: number;
};
/** App hosting database. */
export type AppHostingDatabase = {
    engine: AppHostingDatabaseEngine;
    extensions?: string[];
    migrationCommand?: string[];
    /** One database per organisation; requires migrationCommand. */
    perOrganisation?: boolean;
    /** Data disk in GiB (default 2), within package. 1 to 1024. */
    storageGib?: number;
};
/** App hosting database backup. */
export type AppHostingDatabaseBackup = {
    state: string;
    detail?: string;
    lastSuccessAt?: string;
};
/** App hosting database engine. */
export type AppHostingDatabaseEngine = "postgres";
/** App hosting database export. */
export type AppHostingDatabaseExport = {
    id: string;
    status: string;
    format: string;
    restoreTool: string;
    downloadable: boolean;
    restorable: boolean;
    capturedAt?: string;
    completedAt?: string;
    expiresAt?: string;
    failureReason?: string;
    requestedAt?: string;
    sizeBytes?: number;
    sourceLabel?: string;
};
/** App hosting database export download. */
export type AppHostingDatabaseExportDownload = {
    /** Secret: never log it. */
    url: string;
    fileName: string;
    restoreTool: string;
    expiresAt?: string;
};
/** App hosting database export list. */
export type AppHostingDatabaseExportList = {
    exports: AppHostingDatabaseExport[];
};
/** App hosting database restore. */
export type AppHostingDatabaseRestore = {
    id: string;
    status: string;
    phase: string;
    isOpen: boolean;
    holdsWriters: boolean;
    completedAt?: string;
    failure?: string;
    requestedAt?: string;
};
/** App hosting database restore request. */
export type AppHostingDatabaseRestoreRequest = {
    /** A finished export of this app's database. */
    exportId: string;
    /** Must be true; restoring replaces every row of the live database. */
    confirm: boolean;
};
/** App hosting database status. */
export type AppHostingDatabaseStatus = {
    name: string;
    engine: string;
    extensions: string[];
    backup?: AppHostingDatabaseBackup;
    retirementFailure?: string;
    retirementStatus?: string;
};
/** App hosting declaration. */
export type AppHostingDeclaration = {
    server: AppHostingServer;
    bucket?: AppHostingBucket;
    database?: AppHostingDatabase;
    /** Persistent volumes mounted into the app container. At most 8 items. */
    storage?: AppHostingStorageVolume[];
};
/** App hosting declaration response. */
export type AppHostingDeclarationResponse = {
    declaration: AppHostingDeclaration;
    revision: number;
};
/** App hosting domain. */
export type AppHostingDomain = {
    id: string;
    hostname: string;
    target: AppHostingDomainTarget;
    state: AppHostingDomainState;
    records: AppHostingDomainRecord[];
    main: boolean;
    /** The company domain that covers the name, or the one to prove first. */
    companyDomain?: string;
};
/** App hosting domain list. */
export type AppHostingDomainList = {
    domains: AppHostingDomain[];
};
/** App hosting domain record. */
export type AppHostingDomainRecord = {
    purpose: AppHostingDomainRecordPurpose;
    type: string;
    name: string;
    value: string;
};
/** App hosting domain record purpose. */
export type AppHostingDomainRecordPurpose = "ownership" | "routing";
/** App hosting domain request. */
export type AppHostingDomainRequest = {
    /** At most 253 characters. */
    hostname: string;
    target: AppHostingDomainTarget;
};
/** App hosting domain request target. */
export type AppHostingDomainTarget = "pages" | "server";
/** App hosting domain state. */
export type AppHostingDomainState = "proof_needed" | "dns_pending" | "https_pending" | "ready" | "removing";
/** App hosting env var. */
export type AppHostingEnvVar = {
    name: string;
    value: string;
};
/** App hosting environment limit. */
export type AppHostingEnvironmentLimit = {
    limit: number;
    used: number;
    extraStorage?: AppHostingExtraStoragePolicy;
    hostingPool?: AppHostingPool;
    hostingPoolDetail?: string;
    packages?: AppHostingPackageBudget[];
};
/** App hosting environment limit request. */
export type AppHostingEnvironmentLimitRequest = {
    /** How many server-side app environments the company may hold. 0 to 100. */
    limit?: number;
};
/** App hosting environment list. */
export type AppHostingEnvironmentList = {
    environments: AppHostingEnvironmentSummary[];
};
/** App hosting environment summary. */
export type AppHostingEnvironmentSummary = {
    projectEnvironmentUuid: string;
    state: AppHostingState;
    declaredRevision: number;
    appliedRevision: number;
    deployPending: boolean;
    removalRequested: boolean;
    running: boolean;
    observedAt?: string;
    reasonCode?: AppHostingEnvironmentSummaryReasonCode;
};
/** App hosting environment summary reason code. */
export type AppHostingEnvironmentSummaryReasonCode = "hosting_refused" | "environment_create_refused" | "hosting_environment_missing" | "apply_unavailable" | "apply_failed" | "build_failed" | "retries_exhausted" | "timed_out" | "removal_refused" | "source_unavailable" | "source_archive_too_large" | "secrets_required";
/** App hosting environment summary state. */
export type AppHostingState = "provisioning" | "applying" | "ready" | "failed" | "removing" | "removed";
/** App hosting extra storage policy. */
export type AppHostingExtraStoragePolicy = {
    stepGib: number;
    maxGib: number;
    blockGb: number;
};
/** App hosting fleet migration. */
export type AppHostingFleetMigration = {
    migrationUuid: string;
    companyUuid: string;
    projectEnvironmentUuid: string;
    releaseVersion: string;
    state: AppHostingFleetMigrationState;
    targets: AppHostingFleetMigrationTarget[];
    totalCount: number;
    completedCount: number;
    failedCount: number;
    startedAt: string;
    updatedAt: string;
    completedAt?: string;
};
/** App hosting fleet migration state. */
export type AppHostingFleetMigrationState = "running" | "completed" | "incomplete" | "failed";
/** App hosting fleet migration target. */
export type AppHostingFleetMigrationTarget = {
    migrationUuid: string;
    organisationUuid: string;
    databaseKey: string;
    state: AppHostingFleetMigrationTargetState;
    updatedAt: string;
    exitCode?: number;
    failureReason?: string;
    hostingRunName?: string;
};
/** App hosting fleet migration target state. */
export type AppHostingFleetMigrationTargetState = "pending" | "running" | "completed" | "failed";
/** App hosting git hub callback. */
export type AppHostingGitHubCallback = {
    accountLogin: string;
    repositories: AppHostingGitHubRepository[];
    installationId: number;
    installations?: AppHostingGitHubCallbackInstallation[];
};
/** App hosting git hub callback installation. */
export type AppHostingGitHubCallbackInstallation = {
    accountLogin: string;
    repositories: AppHostingGitHubRepository[];
    installationId: number;
};
/** App hosting git hub callback request. */
export type AppHostingGitHubCallbackRequest = {
    /** Secret: never log it. */
    state: string;
    /** Secret: never log it. */
    code: string;
    installationId?: number;
};
/** App hosting git hub connect. */
export type AppHostingGitHubConnect = {
    expiresAt: string;
    /** Secret: never log it. */
    installUrl: string;
    /** Secret: never log it. */
    authorizeUrl?: string;
};
/** App hosting git hub connection. */
export type AppHostingGitHubConnection = {
    installations: AppHostingGitHubInstallation[];
    configured: boolean;
};
/** App hosting git hub installation. */
export type AppHostingGitHubInstallation = {
    status: AppHostingGitHubInstallationStatus;
    accountLogin: string;
    repositories: AppHostingGitHubShownRepository[];
    installationId: number;
};
/** App hosting git hub installation status. */
export type AppHostingGitHubInstallationStatus = "active" | "suspended" | "removed";
/** App hosting git hub repository. */
export type AppHostingGitHubRepository = {
    fullName: string;
    defaultBranch: string;
    id: number;
    private: boolean;
};
/** App hosting git hub repository request. */
export type AppHostingGitHubRepositoryRequest = {
    installationId: number;
    repositoryId: number;
};
/** App hosting git hub repository selection. */
export type AppHostingGitHubRepositorySelection = {
    repositorySelectionUuid: string;
    repositoryFullName: string;
    status: AppHostingGitHubRepositorySelectionStatus;
    installationId: number;
    repositoryId: number;
};
/** App hosting git hub repository selection status. */
export type AppHostingGitHubRepositorySelectionStatus = "active" | "suspended" | "removed";
/** App hosting git hub shown repository. */
export type AppHostingGitHubShownRepository = {
    fullName: string;
    id: number;
};
/** App hosting log entry. */
export type AppHostingLogEntry = {
    container: string;
    lines: string[];
};
/** App hosting log history. */
export type AppHostingLogHistory = {
    start: string;
    end: string;
    entries: AppHostingLogEntry[];
    excludedEntries: number;
    readable: boolean;
    truncated: boolean;
    detail?: string;
};
/** App hosting logs. */
export type AppHostingLogs = {
    entries: AppHostingLogEntry[];
    readable: boolean;
    detail?: string;
};
/** App hosting org database. */
export type AppHostingOrgDatabase = {
    companyUuid: string;
    projectEnvironmentUuid: string;
    organisationUuid: string;
    databaseKey: string;
    state: AppHostingOrgDatabaseState;
    readyForTraffic: boolean;
    currentRelease: string;
    targetRelease: string;
    createdAt: string;
    updatedAt: string;
    dropAfter?: string;
    failureReason?: string;
    hostingDatabaseUuid?: string;
    lastMigrationExitCode?: number;
    lastMigrationRunName?: string;
    retiredAt?: string;
};
/** App hosting org database list. */
export type AppHostingOrgDatabaseList = {
    orgDatabases: AppHostingOrgDatabase[];
};
/** App hosting org database restore. */
export type AppHostingScopedDatabaseRestore = {
    uuid: string;
    databaseUuid: string;
    status: string;
    phase: string;
    failureReason: string | null;
    requestedAt: string;
    completedAt: string | null;
};
/** App hosting org database restore request. */
export type AppHostingOrgDatabaseRestoreRequest = {
    /** Must be true; restoring replaces the database's current data. */
    confirm: boolean;
    /** Point in time to restore to. */
    recoveryTargetTime?: string;
};
/** App hosting org database retire request. */
export type AppHostingOrgDatabaseRetireRequest = {
    /** Must be true; the database is dropped after the retention period. */
    confirm: boolean;
    /** Days to keep the database before it is dropped; omitted means 7. */
    retainDays?: number;
};
/** App hosting org database state. */
export type AppHostingOrgDatabaseState = "provisioning" | "migrating" | "ready" | "failed" | "retiring" | "retired";
/** App hosting package budget. */
export type AppHostingPackageBudget = {
    size: AppHostingPackageSize;
    cpuMillicores: number;
    memoryMib: number;
    storageGib: number;
    appFilesFloorGib: number;
};
/**
 * A server package size. The limits operation lists what each one includes. `1x`: the smallest package, and
 * the default; `2x`: the middle package; `3x`: the largest package.
 */
export type AppHostingPackageSize = "1x" | "2x" | "3x";
/** App hosting pool. */
export type AppHostingPool = {
    units: number | null;
    total: AppHostingPoolBudget | null;
    remaining: AppHostingPoolBudget | null;
};
/** App hosting pool budget. */
export type AppHostingPoolBudget = {
    cpuRequestMillicores: number;
    cpuLimitMillicores: number;
    memoryRequestMib: number;
    memoryLimitMib: number;
    storageLimitMib: number;
};
/** App hosting private access approve request body. */
export type AppHostingPrivateAccessApproveRequestBody = {
    /** Optional shorter duration in minutes. */
    approvedDurationMinutes?: number;
    /** Optional note recorded with the approval. */
    decisionNote?: string;
};
/** App hosting private access bulk revoke. */
export type AppHostingPrivateAccessBulkRevoke = {
    environmentUuid: string;
    externalOwnerId: string;
    revokedDeviceCount: number;
    revokedGrantCount: number;
    revokedConnectorCount: number;
    cancelledRequestCount: number;
};
/** App hosting private access connector. */
export type AppHostingPrivateAccessConnector = {
    uuid: string;
    environmentUuid: string;
    label: string;
    publicKey: string;
    connectorIp: string;
    tunnelPort: number;
    externalOwnerId: string | null;
    externalOwnerLabel: string | null;
    createdAt: string;
    revokedAt: string | null;
    lastHandshakeAt?: string;
    online?: boolean;
};
/** App hosting private access connector list. */
export type AppHostingPrivateAccessConnectorList = {
    connectors: AppHostingPrivateAccessConnector[];
};
/** App hosting private access connector target. */
export type AppHostingPrivateAccessConnectorTarget = {
    uuid: string;
    environmentUuid: string;
    connectorUuid: string;
    workloadUuid: string;
    label: string;
    createdAt: string;
    targetIp: string;
    listenPort: number;
    remoteHost: string;
    remotePort: number;
    protocol: string;
    serviceHostname?: string;
};
/** App hosting private access connector target list. */
export type AppHostingPrivateAccessConnectorTargetList = {
    connectorTargets: AppHostingPrivateAccessConnectorTarget[];
};
/** App hosting private access create connector request. */
export type AppHostingPrivateAccessCreateConnectorRequest = {
    /** Human-readable site connector name. */
    label: string;
    /** Base64-encoded WireGuard Curve25519 public key. */
    publicKey: string;
};
/** App hosting private access create connector target request. */
export type AppHostingPrivateAccessCreateConnectorTargetRequest = {
    connectorUuid: string;
    /** Human-readable target label. */
    label: string;
    /** Destination IP or hostname reachable from the site connector. */
    remoteHost: string;
    /** Destination port on remoteHost. */
    remotePort: number;
    /** Transport protocol (tcp). */
    protocol?: AppHostingPrivateAccessCreateConnectorTargetRequestProtocol;
    /** Workload UUID; defaults to the environment's app server. */
    workloadUuid?: string;
};
/** Transport protocol (tcp). */
export type AppHostingPrivateAccessCreateConnectorTargetRequestProtocol = "tcp";
/** App hosting private access create grant request. */
export type AppHostingPrivateAccessCreateGrantRequest = {
    deviceUuid: string;
    /** Optional RFC 3339 expiry timestamp. */
    expiresAt?: string;
    /** Grant scope: target (default) or environment. */
    scope?: AppHostingPrivateAccessCreateGrantRequestScope;
    /** Target UUID when scope is target; omitted for environment. */
    targetUuid?: string;
};
/** Grant scope: target (default) or environment. */
export type AppHostingPrivateAccessCreateGrantRequestScope = "target" | "environment";
/** App hosting private access create request body. */
export type AppHostingPrivateAccessCreateRequestBody = {
    deviceUuid: string;
    /** Requested access duration in minutes. */
    requestedDurationMinutes: number;
    /** Reason for requesting temporary access. */
    reason: string;
    /** Access scope: target (default) or environment. */
    scope?: AppHostingPrivateAccessCreateRequestBodyScope;
    /** Target UUID when scope is target. */
    targetUuid?: string;
};
/** Access scope: target (default) or environment. */
export type AppHostingPrivateAccessCreateRequestBodyScope = "target" | "environment";
/** App hosting private access create target request. */
export type AppHostingPrivateAccessCreateTargetRequest = {
    /** Target type: database, website, app, or service. */
    kind: AppHostingPrivateAccessCreateTargetRequestKind;
    /** Access mode for the target. */
    accessMode?: string;
    /** Database UUID when kind is database. */
    databaseUuid?: string;
    /** Hostname when kind is website. */
    hostname?: string;
    /** Target TCP or UDP port. */
    port?: number;
    /** Named workload port when kind is app or service. */
    portName?: string;
    /** Transport protocol. */
    protocol?: AppHostingPrivateAccessCreateTargetRequestProtocol;
    /** Workload UUID for app or service; defaults to app server. */
    workloadUuid?: string;
};
/** Target type: database, website, app, or service. */
export type AppHostingPrivateAccessCreateTargetRequestKind = "database" | "website" | "app" | "service";
/** Transport protocol. */
export type AppHostingPrivateAccessCreateTargetRequestProtocol = "tcp" | "udp";
/** App hosting private access current access. */
export type AppHostingPrivateAccessCurrentAccess = {
    generatedAt: string;
    activeGrants: AppHostingPrivateAccessGrant[];
    pendingRequests: AppHostingPrivateAccessRequest[];
};
/** App hosting private access database connection. */
export type AppHostingPrivateAccessDatabaseConnection = {
    databaseUuid: string;
    engine: string;
    databaseName: string;
    tunnelIp: string;
    port: number;
    verifyCaMode: string;
    verifyFullHost: string;
    verifyFullMode: string;
    caPem: string | null;
    caFileName: string | null;
};
/** App hosting private access database option. */
export type AppHostingPrivateAccessDatabaseOption = {
    uuid: string;
    name: string;
    engine: string;
    configurationKey?: string;
};
/** App hosting private access decision note body. */
export type AppHostingPrivateAccessDecisionNoteBody = {
    /** Optional note recorded with the decision. */
    decisionNote?: string;
};
/** App hosting private access device. */
export type AppHostingPrivateAccessDevice = {
    uuid: string;
    environmentUuid: string;
    label: string;
    publicKey: string;
    deviceIp: string;
    status: string;
    externalOwnerId: string | null;
    externalOwnerLabel: string | null;
    createdAt: string;
    revokedAt: string | null;
};
/** App hosting private access device list. */
export type AppHostingPrivateAccessDeviceList = {
    devices: AppHostingPrivateAccessDevice[];
};
/** App hosting private access enroll device request. */
export type AppHostingPrivateAccessEnrollDeviceRequest = {
    /** Human-readable device label, such as MacBook Pro. */
    label: string;
    /** Base64-encoded WireGuard Curve25519 public key. */
    publicKey: string;
};
/** App hosting private access grant. */
export type AppHostingPrivateAccessGrant = {
    uuid: string;
    environmentUuid: string;
    deviceUuid: string;
    scope: AppHostingPrivateAccessGrantScope;
    expiresAt: string | null;
    remainingSeconds: number | null;
    createdAt: string;
    revokedAt: string | null;
    targetUuid: string | null;
    targetIp: string | null;
    targetPort: number | null;
    targetProtocol: string | null;
};
/** App hosting private access grant list. */
export type AppHostingPrivateAccessGrantList = {
    grants: AppHostingPrivateAccessGrant[];
};
/** App hosting private access grant scope. */
export type AppHostingPrivateAccessGrantScope = "target" | "environment";
/** App hosting private access history. */
export type AppHostingPrivateAccessHistory = {
    items: AppHostingPrivateAccessHistoryItem[];
    eventsQueued: number | null;
    eventsSent: number | null;
    eventsDropped: number | null;
    eventsLastError: string | null;
    truncated?: boolean;
};
/** App hosting private access history item. */
export type AppHostingPrivateAccessHistoryItem = {
    id: string;
    eventType: string;
    outcome: string;
    occurredAt: string;
    actorLabel: string | null;
    deviceUuid: string | null;
    targetUuid: string | null;
    grantUuid: string | null;
    summary: string;
    denyReason: string | null;
};
/** App hosting private access overview. */
export type AppHostingPrivateAccessOverview = {
    databases: AppHostingPrivateAccessDatabaseOption[];
    environmentUuid: string;
    environmentName: string;
    endpointHostname: string | null;
    listenPort: number;
    mtu: number;
    gatewayPublicKey: string;
    dnsServerIp: string;
    dnsDomain: string;
    desiredGeneration: number;
    appliedGeneration: number;
    synced: boolean;
    appliedAt: string | null;
    lastError: string | null;
    deviceCount: number;
    targetCount: number;
    grantCount: number;
    connectorCount: number;
    pendingRequestCount: number;
    eventsQueued: number | null;
    eventsSent: number | null;
    eventsDropped: number | null;
    eventsLastError: string | null;
    devices: AppHostingPrivateAccessDevice[];
    targets: AppHostingPrivateAccessTarget[];
    grants: AppHostingPrivateAccessGrant[];
    requests: AppHostingPrivateAccessRequest[];
    connectors: AppHostingPrivateAccessConnector[];
    connectorTargets: AppHostingPrivateAccessConnectorTarget[];
    defaultWorkloadUuid?: string;
};
/** App hosting private access request. */
export type AppHostingPrivateAccessRequest = {
    uuid: string;
    environmentUuid: string;
    deviceUuid: string;
    scope: AppHostingPrivateAccessRequestScope;
    targetUuid: string | null;
    status: AppHostingPrivateAccessRequestStatus;
    requestedDurationMinutes: number;
    reason: string;
    createdAt: string;
    approvedDurationMinutes: number | null;
    decisionNote: string | null;
    externalRequesterId: string | null;
    externalRequesterLabel: string | null;
    externalDeciderId: string | null;
    externalDeciderLabel: string | null;
    grantUuid: string | null;
    expiresAt: string | null;
    decidedAt: string | null;
};
/** App hosting private access request list. */
export type AppHostingPrivateAccessRequestList = {
    requests: AppHostingPrivateAccessRequest[];
};
/** App hosting private access request scope. */
export type AppHostingPrivateAccessRequestScope = "target" | "environment";
/** App hosting private access request status. */
export type AppHostingPrivateAccessRequestStatus = "pending" | "approved" | "denied" | "cancelled" | "lapsed";
/** App hosting private access revoke owner request. */
export type AppHostingPrivateAccessRevokeOwnerRequest = {
    /** Custd user UUID or machine client ID whose devices should be revoked. */
    externalOwnerId: string;
};
/** App hosting private access target. */
export type AppHostingPrivateAccessTarget = {
    uuid: string;
    environmentUuid: string;
    databaseUuid: string | null;
    workloadUuid: string | null;
    hostname: string | null;
    portName: string | null;
    databaseConnection: AppHostingPrivateAccessDatabaseConnection | null;
    createdAt: string;
    kind: AppHostingPrivateAccessTargetKind;
    targetIp: string;
    protocol: AppHostingPrivateAccessTargetProtocol;
    port: number;
    accessMode: string;
    dnsName: string | null;
    dnsAliases: string[];
};
/** App hosting private access target kind. */
export type AppHostingPrivateAccessTargetKind = "database" | "website" | "app" | "service";
/** App hosting private access target list. */
export type AppHostingPrivateAccessTargetList = {
    targets: AppHostingPrivateAccessTarget[];
};
/** App hosting private access target mode request. */
export type AppHostingPrivateAccessTargetModeRequest = {
    /** Target access mode: standing or request_only. */
    accessMode: AppHostingPrivateAccessTargetModeRequestAccessMode;
    /** When true, previews affected grants without modifying them. */
    dryRun: boolean;
};
/** Target access mode: standing or request_only. */
export type AppHostingPrivateAccessTargetModeRequestAccessMode = "standing" | "request_only";
/** App hosting private access target mode result. */
export type AppHostingPrivateAccessTargetModeResult = {
    targetUuid: string;
    accessMode: AppHostingPrivateAccessTargetModeResultAccessMode;
    dryRun: boolean;
    affectedStandingGrants: number;
    affectedEnvironmentGrants: number;
    revokedGrantCount: number;
};
/** App hosting private access target mode result access mode. */
export type AppHostingPrivateAccessTargetModeResultAccessMode = "standing" | "request_only";
/** App hosting private access target protocol. */
export type AppHostingPrivateAccessTargetProtocol = "tcp" | "udp";
/** App hosting removal receipt. */
export type AppHostingRemovalReceipt = {
    reference: string;
    dataRecoverableUntil?: string;
    deletionApprovedAt?: string;
};
/** App hosting resource status. */
export type AppHostingResourceStatus = {
    databases: AppHostingDatabaseStatus[];
    buckets: AppHostingBucketStatus[];
};
/** App hosting schedule. */
export type AppHostingSchedule = {
    /** Lower-case name of at most 63 letters, digits and underscores, starting with a letter. */
    key: string;
    /** 1 to 32 items. */
    command: string[];
    /** Five-field cron expression such as *\/5 * * * *. */
    cron: string;
    /** 0 to 86400. */
    timeoutSeconds?: number;
    /** IANA timezone name such as UTC or Europe/Amsterdam; empty means UTC. */
    timezone?: string;
};
/** App hosting schedule job. */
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
/** App hosting schedule jobs. */
export type AppHostingScheduleJobs = {
    /** cluster when run history was read, or unavailable when it could not be read. */
    source: string;
    jobs: AppHostingScheduleJob[];
    runs: AppHostingScheduleRun[];
    detail?: string;
};
/** App hosting schedule run. */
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
/** App hosting schedule run accepted. */
export type AppHostingScheduleRunAccepted = {
    scheduleKey: string;
    runToken: string;
    runName: string;
    message: string;
};
/** App hosting schedule run log. */
export type AppHostingScheduleRunLog = {
    source: string;
    output: string;
    name: string;
    detail?: string;
};
/** App hosting secret env. */
export type AppHostingSecretEnv = {
    name: string;
};
/** App hosting selected repository. */
export type AppHostingSelectedRepository = {
    connected: boolean;
    repository?: AppHostingGitHubRepositorySelection;
};
/** App hosting server. */
export type AppHostingServer = {
    /** From Select a GitHub repository. */
    repositorySelectionUuid: string;
    /** The command that starts the server, such as ["./server"], run in the source root. 1 to 32 items. */
    runCommand: string[];
    runtime: AppHostingServerRuntime;
    /** The HTTP path that answers 2xx when the server is ready. */
    healthPath: string;
    resources: AppHostingServerResources;
    port: number;
    /** Left out, the repository's default branch. */
    branch?: string;
    /**
     * The command that builds the server in the source root, such as ["go", "build", "-o", "bin/server", "."];
     * a compiled runtime's build must write the executable runCommand names. 1 to 32 items.
     */
    buildCommand?: string[];
    /** When GitHub pushes deploy the server; manual waits for an explicit deploy call. */
    deployTrigger?: AppHostingServerDeployTrigger;
    /** Public values; DATABASE_URL, S3_* and CUSTD_* are reserved. */
    env?: AppHostingEnvVar[];
    /**
     * Extra two-copy NVMe storage added on top of the package's included storage, in whole GiB (rounded up to
     * 10 GiB steps, up to 1000 GiB). Add-only on a running environment. 0 to 1000.
     */
    extraStorageGib?: number;
    /**
     * The command that installs dependencies in the source root before the build, such as ["npx", "--yes",
     * "pnpm@12.18.0", "install", "--frozen-lockfile"]; left out, Hosting runs the runtime's default install
     * step. 1 to 32 items.
     */
    installCommand?: string[];
    /** The server package size. Left out, it is 1x. */
    packageSize?: AppHostingPackageSize;
    /**
     * Path prefixes on the app's own domain proxied to this server, such as ["/api/"] for SPA + API or ["/"]
     * for full SSR. Empty defaults to ["/api/"] with a static release, or ["/"] without one. Custd-owned paths
     * (/.well-known/custd.json, /downloads/, /cards/) always stay served by Custd. At most 16 items.
     */
    routes?: string[];
    runtimeVersion?: string;
    /**
     * Named recurring jobs run from the app's release bundle with the server's environment. Removing a job from
     * the list removes it from Hosting on the next apply. At most 32 items.
     */
    schedules?: AppHostingSchedule[];
    /**
     * Secret values, by name only. Set each value with Set a secret value; the app starts once every one has a
     * value.
     */
    secrets?: AppHostingSecretEnv[];
    /**
     * Repository paths dropped from the uploaded source archive before it is measured and sent, such as
     * ["packages/frontend"] in a monorepo whose build needs only part of the tree. The build never sees them. A
     * path must not be the source root or above it. At most 32 items.
     */
    sourceExclude?: string[];
    /**
     * The directory in the repository the build runs in, such as packages/server; empty for the repository
     * root. The build still sees the whole repository. At most 256 characters.
     */
    sourceRoot?: string;
    /**
     * Operating-system packages the server runs with, each matching ^[a-z][a-z0-9-]{0,62}$. Use the names of
     * the runtime's distribution, such as tesseract-ocr or poppler-utils on Debian. Hosting installs them with
     * the build and refuses a name the distribution does not offer. 1 to 16 items. No repeated items.
     */
    systemPackages?: string[];
};
/** When GitHub pushes deploy the server; manual waits for an explicit deploy call. */
export type AppHostingServerDeployTrigger = "push" | "manual";
/** App hosting server resources. */
export type AppHostingServerResources = {
    cpuRequestMillicores: number;
    memoryRequestMib: number;
    cpuLimitMillicores?: number;
    memoryLimitMib?: number;
};
/** App hosting server runtime. */
export type AppHostingServerRuntime = "dotnet" | "go" | "laravel" | "node" | "python" | "ruby" | "rust";
/** App hosting site copy. */
export type AppHostingSiteCopy = {
    uuid: string;
    /** Only moves forward. */
    state: AppHostingSiteCopyState;
    createdAt: string;
    /** When Custd deletes the copy by itself. It cannot be moved. */
    expiresAt: string;
    /** The private https address, only while the copy is ready. */
    address?: string;
    deletedAt?: string;
    reason?: AppHostingSiteCopyReason;
};
/** App hosting site copy access credential. */
export type AppHostingSiteCopyAccessCredential = {
    /** HTTP request header name carrying the token (X-Custd-Copy-Credential). */
    header: string;
    /** Short-lived RS256 JWT verified by the copy gateway's OIDC JWKS. Secret: never log it. */
    token: string;
    /** When the issued token expires. */
    expiresAt: string;
    /** The isolated copy's private https origin. */
    address: string;
};
/** App hosting site copy captured mail message. */
export type AppHostingSiteCopyCapturedMailMessage = {
    id: string;
    from: string;
    subject: string;
    text: string;
    /** Untrusted HTML produced by the site; never render unsanitized. */
    html: string;
    to: string[];
    truncated: boolean;
};
/** App hosting site copy captured mail page. */
export type AppHostingSiteCopyCapturedMailPage = {
    messages: AppHostingSiteCopyCapturedMailSummary[];
    total: number;
};
/** App hosting site copy captured mail summary. */
export type AppHostingSiteCopyCapturedMailSummary = {
    id: string;
    from: string;
    subject: string;
    capturedAt: string;
    to: string[];
    sizeBytes: number;
    attachments: number;
};
/** App hosting site copy check pages request. */
export type AppHostingSiteCopyCheckPagesRequest = {
    /** At most 200 characters. */
    checkoutPath?: string;
    /** Subset of home, sign_in, admin, checkout. Defaults to all four. */
    pages?: string[];
};
/** App hosting site copy confirm import request. */
export type AppHostingSiteCopyConfirmImportRequest = {
    /** At most 16 characters. */
    phpVersion?: string;
};
/** App hosting site copy file input. */
export type AppHostingSiteCopyFileInput = {
    /** Current SHA-256 hex digest, or null when the file must not exist yet. */
    expectedSha256: string | null;
    /** 1 to 1024 characters. */
    path: string;
    contentBase64: string;
};
/** App hosting site copy file replacement. */
export type AppHostingSiteCopyFileReplacement = {
    uuid: string;
    state: AppHostingSiteCopyFileReplacementState;
    startedAt: string;
    files: AppHostingSiteCopyFileResult[];
    finishedAt?: string;
};
/** App hosting site copy file replacement state. */
export type AppHostingSiteCopyFileReplacementState = "running" | "passed" | "failed" | "unavailable";
/** App hosting site copy file result. */
export type AppHostingSiteCopyFileResult = {
    path: string;
    outcome: AppHostingSiteCopyFileResultOutcome;
    sha256?: string;
};
/** App hosting site copy file result outcome. */
export type AppHostingSiteCopyFileResultOutcome = "replaced" | "unchanged" | "not_applied" | "conflict" | "missing" | "unsafe_path" | "write_failed";
/** App hosting site copy import. */
export type AppHostingSiteCopyImport = {
    uuid: string;
    status: AppHostingSiteCopyImportStatus;
    inputLocation: string;
    settings: AppHostingSiteCopyImportSettings;
    expiresAt: string;
    restartable: boolean;
    stagingRetryable: boolean;
    archiveSha256?: string;
    awaitingFiles?: string[];
    bundleBytes?: number;
    consumedAt?: string;
    databaseBytes?: number;
    detected?: AppHostingSiteCopyImportDetection;
    failedAt?: string;
    failureReason?: string;
    fileCount?: number;
    inputTreeSha256?: string;
    omissions?: string[];
    recoveryUuid?: string;
    restartableUntil?: string;
    stagedAt?: string;
};
/** App hosting site copy import detection. */
export type AppHostingSiteCopyImportDetection = {
    wordpressRoot: string;
    tablePrefix: string;
    prefixSource: string;
    completePrefixes?: string[];
    sourceUrl?: string;
    version?: string;
};
/** App hosting site copy import discard. */
export type AppHostingSiteCopyImportDiscard = {
    message: string;
};
/** App hosting site copy import settings. */
export type AppHostingSiteCopyImportSettings = {
    checkOldLinks: boolean;
    oldAddress?: string;
    tablePrefix?: string;
};
/** App hosting site copy import status. */
export type AppHostingSiteCopyImportStatus = "uploading" | "received" | "staged" | "failed" | "consumed";
/** App hosting site copy import upload file. */
export type AppHostingSiteCopyImportUploadFile = {
    /** 1 to 255 characters. */
    name: string;
    /** At least 1. */
    bytes: number;
};
/** App hosting site copy list. */
export type AppHostingSiteCopyList = {
    siteCopies: AppHostingSiteCopy[];
    /** How many copies the company may hold at once, over all its environments. */
    limit: number;
};
/** App hosting site copy open import request. */
export type AppHostingSiteCopyOpenImportRequest = {
    /** At least 1 item. */
    files: AppHostingSiteCopyImportUploadFile[];
};
/** App hosting site copy page check. */
export type AppHostingSiteCopyPageCheck = {
    uuid: string;
    state: AppHostingSiteCopyPageCheckState;
    startedAt: string;
    pages: AppHostingSiteCopyPageResult[];
    finishedAt?: string;
};
/** App hosting site copy page check state. */
export type AppHostingSiteCopyPageCheckState = "running" | "passed" | "failed" | "unavailable";
/** App hosting site copy page result. */
export type AppHostingSiteCopyPageResult = {
    page: AppHostingSiteCopyPageResultPage;
    outcome: AppHostingSiteCopyPageResultOutcome;
    durationMilliseconds?: number;
    path?: string;
    statusCode?: number;
    title?: string;
};
/** App hosting site copy page result outcome. */
export type AppHostingSiteCopyPageResultOutcome = "ok" | "error_shown" | "http_error" | "redirected_away" | "sign_in_refused" | "no_answer";
/** App hosting site copy page result page. */
export type AppHostingSiteCopyPageResultPage = "home" | "sign_in" | "admin" | "checkout";
/** App hosting site copy reason. */
export type AppHostingSiteCopyReason = "requested" | "expired" | "isolation_unavailable" | "hosting_refused" | "environment_missing";
/** App hosting site copy recovery. */
export type AppHostingSiteCopyRecovery = {
    uuid: string;
    workloadUuid: string;
    workloadName: string;
    action: string;
    status: string;
    phase: string;
    isOpen: boolean;
    isRunning: boolean;
    holdsWriters: boolean;
    canCancel: boolean;
    cancelledAt?: string;
    completedAt?: string;
    completedSteps?: string[];
    confirmedAt?: string;
    failure?: string;
    requestedAt?: string;
};
/** App hosting site copy replace files request. */
export type AppHostingSiteCopyReplaceFilesRequest = {
    /** 1 to 50 items. */
    files: AppHostingSiteCopyFileInput[];
};
/** App hosting site copy request. */
export type AppHostingSiteCopyRequest = {
    /** How long the copy lives. 15 to 1440. Default 240. */
    expiresInMinutes?: number;
};
/** Only moves forward. */
export type AppHostingSiteCopyState = "creating" | "protecting" | "ready" | "deleting" | "deleted";
/** App hosting site copy update import settings request. */
export type AppHostingSiteCopyUpdateImportSettingsRequest = {
    tablePrefix: string | null;
    oldAddress: string | null;
    checkOldLinks: boolean;
};
/** App hosting status. */
export type AppHostingStatus = {
    state: AppHostingState;
    declaredRevision: number;
    appliedRevision: number;
    attempts: number;
    deployPending: boolean;
    removalRequested: boolean;
    running: boolean;
    nextAttemptAt?: string;
    observedAt?: string;
    reasonCode?: AppHostingStatusReasonCode;
    reasonDetail?: string;
    removal?: AppHostingRemovalReceipt;
    sourceCommitSha?: string;
};
/** App hosting status reason code. */
export type AppHostingStatusReasonCode = "hosting_refused" | "environment_create_refused" | "hosting_environment_missing" | "apply_unavailable" | "apply_failed" | "build_failed" | "retries_exhausted" | "timed_out" | "removal_refused" | "source_unavailable" | "source_archive_too_large" | "secrets_required";
/** App hosting storage. */
export type AppHostingStorageVolume = {
    key: string;
    /** Where the volume is mounted: a path under /data/, without .. segments. */
    mountPath: string;
    /** 1 to 1048576. */
    sizeMib: number;
};
/** Include database TLS CA material (default true); false for polling. */
export type GetAppHostingPrivateAccessIncludeTls = "true" | "false";
/** Optional request status filter. */
export type ListAppHostingPrivateAccessRequestsStatus = "pending" | "approved" | "denied" | "cancelled" | "lapsed";
/** The company and app environment a hosting call acts on. */
export type AppHostingEnvironment = {
    /** The company that owns the project environment. */
    companySlug: string;
    /** The app's project environment. */
    projectEnvironmentUuid: string;
};
/** What `getAppHostingLogHistory` asks for. */
export type AppHostingLogHistoryQuery = {
    /** Window start as an RFC 3339 time. Defaults to one hour before end. */
    start?: string;
    /** Window end as an RFC 3339 time. Defaults to now. */
    end?: string;
    /** Maximum entries, at most 200. Defaults to Hosting's 100 when zero. */
    limit?: number;
};
/** The options of `getAppHostingPrivateAccess`. */
export type AppHostingPrivateAccessRequestOptions = RequestOptions & {
    /** Include database TLS CA material (default true); false for polling. */
    include_tls?: GetAppHostingPrivateAccessIncludeTls;
};
/** What `getAppHostingPrivateAccessHistory` asks for. */
export type GetAppHostingPrivateAccessHistoryQuery = {
    /** Optional inclusive RFC 3339 lower bound. */
    since?: string;
    /** Optional inclusive RFC 3339 upper bound. */
    until?: string;
    /** Optional maximum number of entries to return. */
    limit?: number;
};
/** What `exportAppHostingPrivateAccessHistory` asks for. */
export type ExportAppHostingPrivateAccessHistoryQuery = {
    /** Optional inclusive RFC 3339 lower bound. */
    since?: string;
    /** Optional inclusive RFC 3339 upper bound. */
    until?: string;
};
/** What `siteCopyCapturedMail` asks for. */
export type ListAppHostingSiteCopyCapturedMailQuery = {
    /** Optional search text across captured messages. */
    search?: string;
    /** Maximum messages to return (1 to 100). 1 to 100. */
    limit?: number;
};
/** What `listAppHostingBucketVersions` asks for. */
export type AppHostingBucketVersionQuery = {
    /** Filter versions to object keys starting with this prefix. */
    prefix?: string;
    /** Pagination key marker from a previous page's nextKeyMarker. */
    keyMarker?: string;
    /** Pagination version ID marker from a previous page's nextVersionIdMarker. */
    versionIdMarker?: string;
    /** Maximum number of object versions to return. At least 1. */
    limit?: number;
};
/** Hosting for an app: its declaration, deployments, domains, storage and databases. */
export declare class AppHostingCalls {
    protected readonly request: ApiRequester;
    constructor(request: ApiRequester);
    /** Read the company's app environment limit. */
    environmentLimit(companySlug: string, options?: RequestOptions): Promise<AppHostingEnvironmentLimit>;
    /** Set the company's app environment limit. */
    setEnvironmentLimit(companySlug: string, body: AppHostingEnvironmentLimitRequest, options?: RequestOptions): Promise<AppHostingEnvironmentLimit>;
    /** List the company's server-side apps. */
    list(companySlug: string, options?: RequestOptions): Promise<AppHostingEnvironmentList>;
    /**
     * Remove the app and its resources.
     * @param confirm The project environment's UUID, again: removal deletes the app's server, database and bucket.
     */
    remove(env: AppHostingEnvironment, confirm: string, options?: RequestOptions): Promise<AppHostingStatus>;
    /** Read the app's declaration. */
    declaration(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingDeclarationResponse>;
    /** Declare a project environment's server-side app. */
    declare(env: AppHostingEnvironment, body: AppHostingDeclaration, options?: RequestOptions): Promise<AppHostingDeclarationResponse>;
    /** Deploy the app from its repository. */
    deploy(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingStatus>;
    /** Add a domain to the app. */
    addDomain(env: AppHostingEnvironment, body: AppHostingDomainRequest, options?: RequestOptions): Promise<AppHostingDomain>;
    /** List the app's own domains. */
    domains(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingDomainList>;
    /**
     * Remove a domain from the app.
     * @param domainId One of this app's domains.
     */
    removeDomain(env: AppHostingEnvironment, domainId: string, options?: RequestOptions): Promise<void>;
    /**
     * Check a domain's DNS.
     * @param domainId One of this app's domains.
     */
    checkDomain(env: AppHostingEnvironment, domainId: string, options?: RequestOptions): Promise<AppHostingDomain>;
    /**
     * Make a domain the server's main address.
     * @param domainId One of this app's domains.
     */
    makeDomainMain(env: AppHostingEnvironment, domainId: string, options?: RequestOptions): Promise<AppHostingDomain>;
    /** Read the company's GitHub connection. */
    gitHub(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingGitHubConnection>;
    /** Finish connecting GitHub. */
    completeGitHub(env: AppHostingEnvironment, body: AppHostingGitHubCallbackRequest, options?: RequestOptions): Promise<AppHostingGitHubCallback>;
    /** Start connecting GitHub. */
    connectGitHub(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingGitHubConnect>;
    /** Select the app's GitHub repository. */
    selectRepository(env: AppHostingEnvironment, body: AppHostingGitHubRepositoryRequest, options?: RequestOptions): Promise<AppHostingGitHubRepositorySelection>;
    /** Read the app's GitHub repository. */
    repository(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingSelectedRepository>;
    /** Read the app's retained output for a time range. */
    getAppHostingLogHistory(env: AppHostingEnvironment, query?: AppHostingLogHistoryQuery, options?: RequestOptions): Promise<AppHostingLogHistory>;
    /** Read the app's recent output. */
    logs(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingLogs>;
    /** Read private access overview. */
    getAppHostingPrivateAccess(env: AppHostingEnvironment, options?: AppHostingPrivateAccessRequestOptions): Promise<AppHostingPrivateAccessOverview>;
    /** Create a site connector target. */
    createAppHostingPrivateAccessConnectorTarget(env: AppHostingEnvironment, body: AppHostingPrivateAccessCreateConnectorTargetRequest, options?: RequestOptions): Promise<AppHostingPrivateAccessConnectorTarget>;
    /** List site connector targets. */
    listAppHostingPrivateAccessConnectorTargets(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingPrivateAccessConnectorTargetList>;
    /**
     * Remove a site connector target.
     * @param connectorTargetUuid Connector target UUID.
     */
    deleteAppHostingPrivateAccessConnectorTarget(env: AppHostingEnvironment, connectorTargetUuid: string, options?: RequestOptions): Promise<void>;
    /** Enroll a site connector. */
    createAppHostingPrivateAccessConnector(env: AppHostingEnvironment, body: AppHostingPrivateAccessCreateConnectorRequest, options?: RequestOptions): Promise<AppHostingPrivateAccessConnector>;
    /** List private access connectors. */
    listAppHostingPrivateAccessConnectors(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingPrivateAccessConnectorList>;
    /**
     * Revoke a site connector.
     * @param connectorUuid Connector UUID.
     */
    deleteAppHostingPrivateAccessConnector(env: AppHostingEnvironment, connectorUuid: string, options?: RequestOptions): Promise<void>;
    /** Read current private access. */
    getAppHostingPrivateAccessCurrentAccess(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingPrivateAccessCurrentAccess>;
    /** Export current private access. */
    exportAppHostingPrivateAccessCurrentAccess(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingPrivateAccessCurrentAccess>;
    /** Enroll a private access device. */
    enrollAppHostingPrivateAccessDevice(env: AppHostingEnvironment, body: AppHostingPrivateAccessEnrollDeviceRequest, options?: RequestOptions): Promise<AppHostingPrivateAccessDevice>;
    /**
     * List private access devices.
     * @param externalOwnerId Optional owner filter.
     */
    listAppHostingPrivateAccessDevices(env: AppHostingEnvironment, externalOwnerId?: string, options?: RequestOptions): Promise<AppHostingPrivateAccessDeviceList>;
    /** Revoke devices by owner. */
    revokeAppHostingPrivateAccessOwnerDevices(env: AppHostingEnvironment, body: AppHostingPrivateAccessRevokeOwnerRequest, options?: RequestOptions): Promise<AppHostingPrivateAccessBulkRevoke>;
    /**
     * Revoke a private access device.
     * @param deviceUuid Device UUID.
     */
    revokeAppHostingPrivateAccessDevice(env: AppHostingEnvironment, deviceUuid: string, options?: RequestOptions): Promise<AppHostingPrivateAccessDevice>;
    /** Grant private access. */
    createAppHostingPrivateAccessGrant(env: AppHostingEnvironment, body: AppHostingPrivateAccessCreateGrantRequest, options?: RequestOptions): Promise<AppHostingPrivateAccessGrant>;
    /** List private access grants. */
    listAppHostingPrivateAccessGrants(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingPrivateAccessGrantList>;
    /**
     * Revoke a private access grant.
     * @param grantUuid Grant UUID.
     */
    deleteAppHostingPrivateAccessGrant(env: AppHostingEnvironment, grantUuid: string, options?: RequestOptions): Promise<void>;
    /** Read private access history. */
    getAppHostingPrivateAccessHistory(env: AppHostingEnvironment, query?: GetAppHostingPrivateAccessHistoryQuery, options?: RequestOptions): Promise<AppHostingPrivateAccessHistory>;
    /** Export private access history. */
    exportAppHostingPrivateAccessHistory(env: AppHostingEnvironment, query?: ExportAppHostingPrivateAccessHistoryQuery, options?: RequestOptions): Promise<AppHostingPrivateAccessHistory>;
    /** Reconcile private access. */
    reconcileAppHostingPrivateAccess(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingPrivateAccessOverview>;
    /** Request temporary private access. */
    createAppHostingPrivateAccessRequest(env: AppHostingEnvironment, body: AppHostingPrivateAccessCreateRequestBody, options?: RequestOptions): Promise<AppHostingPrivateAccessRequest>;
    /**
     * List private access requests.
     * @param status Optional request status filter.
     */
    listAppHostingPrivateAccessRequests(env: AppHostingEnvironment, status?: ListAppHostingPrivateAccessRequestsStatus, options?: RequestOptions): Promise<AppHostingPrivateAccessRequestList>;
    /**
     * Approve private access request.
     * @param requestUuid Access request UUID.
     */
    approveAppHostingPrivateAccessRequest(env: AppHostingEnvironment, requestUuid: string, body: AppHostingPrivateAccessApproveRequestBody, options?: RequestOptions): Promise<AppHostingPrivateAccessRequest>;
    /**
     * Cancel private access request.
     * @param requestUuid Access request UUID.
     */
    cancelAppHostingPrivateAccessRequest(env: AppHostingEnvironment, requestUuid: string, body: AppHostingPrivateAccessDecisionNoteBody, options?: RequestOptions): Promise<AppHostingPrivateAccessRequest>;
    /**
     * Deny private access request.
     * @param requestUuid Access request UUID.
     */
    denyAppHostingPrivateAccessRequest(env: AppHostingEnvironment, requestUuid: string, body: AppHostingPrivateAccessDecisionNoteBody, options?: RequestOptions): Promise<AppHostingPrivateAccessRequest>;
    /** Expose a private access target. */
    createAppHostingPrivateAccessTarget(env: AppHostingEnvironment, body: AppHostingPrivateAccessCreateTargetRequest, options?: RequestOptions): Promise<AppHostingPrivateAccessTarget>;
    /** List private access targets. */
    listAppHostingPrivateAccessTargets(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingPrivateAccessTargetList>;
    /**
     * Update private access target mode.
     * @param targetUuid Target UUID.
     */
    updateAppHostingPrivateAccessTargetMode(env: AppHostingEnvironment, targetUuid: string, body: AppHostingPrivateAccessTargetModeRequest, options?: RequestOptions): Promise<AppHostingPrivateAccessTargetModeResult>;
    /**
     * Remove a private access target.
     * @param targetUuid Target UUID.
     */
    deleteAppHostingPrivateAccessTarget(env: AppHostingEnvironment, targetUuid: string, options?: RequestOptions): Promise<void>;
    /** Read the app's database and bucket. */
    resources(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingResourceStatus>;
    /** List the app's scheduled jobs and recent runs. */
    listAppHostingSchedules(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingScheduleJobs>;
    /**
     * Read a scheduled job run's output.
     * @param runName A run name returned by List the app's scheduled jobs and recent runs.
     */
    getAppHostingScheduleRunLog(env: AppHostingEnvironment, runName: string, options?: RequestOptions): Promise<AppHostingScheduleRunLog>;
    /**
     * Pause a scheduled job.
     * @param key The declared schedule key, such as cleanup.
     */
    pauseAppHostingSchedule(env: AppHostingEnvironment, key: string, options?: RequestOptions): Promise<void>;
    /**
     * Resume a paused scheduled job.
     * @param key The declared schedule key, such as cleanup.
     */
    resumeAppHostingSchedule(env: AppHostingEnvironment, key: string, options?: RequestOptions): Promise<void>;
    /**
     * Run a scheduled job now.
     * @param key The declared schedule key, such as cleanup.
     */
    runAppHostingScheduleNow(env: AppHostingEnvironment, key: string, options?: RequestOptions): Promise<AppHostingScheduleRunAccepted>;
    /**
     * Set a secret value.
     * @param name A secret the latest declaration names.
     * @param value Up to 16384 bytes. 1 to 16384 characters. Secret: never log it.
     */
    setSecret(env: AppHostingEnvironment, name: string, value: string, options?: RequestOptions): Promise<void>;
    /** Give the app's server its credential. */
    giveServerCredential(env: AppHostingEnvironment, options?: RequestOptions): Promise<void>;
    /** Create a temporary site copy. */
    createSiteCopy(env: AppHostingEnvironment, body: AppHostingSiteCopyRequest, options?: RequestOptions): Promise<AppHostingSiteCopy>;
    /** List temporary site copies. */
    siteCopies(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingSiteCopyList>;
    /**
     * Read a temporary site copy.
     * @param siteCopyUuid A copy that List temporary site copies returned.
     */
    siteCopy(env: AppHostingEnvironment, siteCopyUuid: string, options?: RequestOptions): Promise<AppHostingSiteCopy>;
    /**
     * Delete a temporary site copy.
     * @param siteCopyUuid A copy that List temporary site copies returned.
     */
    deleteSiteCopy(env: AppHostingEnvironment, siteCopyUuid: string, options?: RequestOptions): Promise<AppHostingSiteCopy>;
    /**
     * Issue a short-lived access credential for a temporary site copy.
     * @param siteCopyUuid A copy that List temporary site copies returned.
     */
    issueSiteCopyAccessCredential(env: AppHostingEnvironment, siteCopyUuid: string, options?: RequestOptions): Promise<AppHostingSiteCopyAccessCredential>;
    /**
     * List captured email messages from a temporary site copy.
     * @param siteCopyUuid A copy that List temporary site copies returned.
     */
    siteCopyCapturedMail(env: AppHostingEnvironment, siteCopyUuid: string, query?: ListAppHostingSiteCopyCapturedMailQuery, options?: RequestOptions): Promise<AppHostingSiteCopyCapturedMailPage>;
    /**
     * Read one captured email message from a temporary site copy.
     * @param siteCopyUuid A copy that List temporary site copies returned.
     * @param messageId A captured message identifier. 8 to 64 characters.
     */
    siteCopyCapturedMailMessage(env: AppHostingEnvironment, siteCopyUuid: string, messageId: string, options?: RequestOptions): Promise<AppHostingSiteCopyCapturedMailMessage>;
    /**
     * Replace named files atomically in a temporary site copy.
     * @param siteCopyUuid A copy that List temporary site copies returned.
     */
    replaceSiteCopyFiles(env: AppHostingEnvironment, siteCopyUuid: string, body: AppHostingSiteCopyReplaceFilesRequest, options?: RequestOptions): Promise<AppHostingSiteCopyFileReplacement>;
    /**
     * Read a temporary site copy file-replacement task.
     * @param siteCopyUuid A copy that List temporary site copies returned.
     * @param taskUuid A file-replacement or page-check task on this copy.
     */
    siteCopyFileReplacement(env: AppHostingEnvironment, siteCopyUuid: string, taskUuid: string, options?: RequestOptions): Promise<AppHostingSiteCopyFileReplacement>;
    /**
     * Open a WordPress import upload on a temporary site copy.
     * @param siteCopyUuid A copy that List temporary site copies returned.
     */
    openSiteCopyImport(env: AppHostingEnvironment, siteCopyUuid: string, body: AppHostingSiteCopyOpenImportRequest, options?: RequestOptions): Promise<AppHostingSiteCopyImport>;
    /**
     * Read a temporary site copy import.
     * @param siteCopyUuid A copy that List temporary site copies returned.
     * @param importUuid An import opened on this copy.
     */
    siteCopyImport(env: AppHostingEnvironment, siteCopyUuid: string, importUuid: string, options?: RequestOptions): Promise<AppHostingSiteCopyImport>;
    /**
     * Discard an unconfirmed site copy import.
     * @param siteCopyUuid A copy that List temporary site copies returned.
     * @param importUuid An import opened on this copy.
     */
    discardSiteCopyImport(env: AppHostingEnvironment, siteCopyUuid: string, importUuid: string, options?: RequestOptions): Promise<AppHostingSiteCopyImportDiscard>;
    /**
     * Confirm and start restoring a staged site copy import.
     * @param siteCopyUuid A copy that List temporary site copies returned.
     * @param importUuid An import opened on this copy.
     */
    confirmSiteCopyImport(env: AppHostingEnvironment, siteCopyUuid: string, importUuid: string, body: AppHostingSiteCopyConfirmImportRequest, options?: RequestOptions): Promise<AppHostingSiteCopyRecovery>;
    /**
     * Retry staging a temporary site copy import.
     * @param siteCopyUuid A copy that List temporary site copies returned.
     * @param importUuid An import opened on this copy.
     */
    retrySiteCopyImportStaging(env: AppHostingEnvironment, siteCopyUuid: string, importUuid: string, options?: RequestOptions): Promise<AppHostingSiteCopyImport>;
    /**
     * Update settings on a staged site copy import.
     * @param siteCopyUuid A copy that List temporary site copies returned.
     * @param importUuid An import opened on this copy.
     */
    updateSiteCopyImportSettings(env: AppHostingEnvironment, siteCopyUuid: string, importUuid: string, body: AppHostingSiteCopyUpdateImportSettingsRequest, options?: RequestOptions): Promise<AppHostingSiteCopyImport>;
    /**
     * Check named pages from inside a temporary site copy.
     * @param siteCopyUuid A copy that List temporary site copies returned.
     */
    checkSiteCopyPages(env: AppHostingEnvironment, siteCopyUuid: string, body: AppHostingSiteCopyCheckPagesRequest, options?: RequestOptions): Promise<AppHostingSiteCopyPageCheck>;
    /**
     * Read a temporary site copy page-check task.
     * @param siteCopyUuid A copy that List temporary site copies returned.
     * @param taskUuid A file-replacement or page-check task on this copy.
     */
    siteCopyPageCheck(env: AppHostingEnvironment, siteCopyUuid: string, taskUuid: string, options?: RequestOptions): Promise<AppHostingSiteCopyPageCheck>;
    /**
     * Read a temporary site copy recovery.
     * @param siteCopyUuid A copy that List temporary site copies returned.
     * @param recoveryUuid A recovery started on this copy.
     */
    siteCopyRecovery(env: AppHostingEnvironment, siteCopyUuid: string, recoveryUuid: string, options?: RequestOptions): Promise<AppHostingSiteCopyRecovery>;
    /**
     * Cancel a temporary site copy recovery.
     * @param siteCopyUuid A copy that List temporary site copies returned.
     * @param recoveryUuid A recovery started on this copy.
     */
    cancelSiteCopyRecovery(env: AppHostingEnvironment, siteCopyUuid: string, recoveryUuid: string, options?: RequestOptions): Promise<AppHostingSiteCopyRecovery>;
    /**
     * Retry a temporary site copy recovery.
     * @param siteCopyUuid A copy that List temporary site copies returned.
     * @param recoveryUuid A recovery started on this copy.
     */
    retrySiteCopyRecovery(env: AppHostingEnvironment, siteCopyUuid: string, recoveryUuid: string, options?: RequestOptions): Promise<AppHostingSiteCopyRecovery>;
    /** Read the app's status. */
    status(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingStatus>;
    /**
     * Read the app's CPU, memory and storage over time.
     * @param range The window, ending now. Default 24h.
     */
    usage(env: AppHostingEnvironment, range?: ResourceUsageRange, options?: RequestOptions): Promise<ResourceUsageReport>;
    /**
     * Read the app's current CPU and memory.
     * @param speed A new sample about every 10, 15 or 30 seconds. Default standard.
     */
    usageLive(env: AppHostingEnvironment, speed?: ResourceUsageSpeed, options?: RequestOptions): Promise<ResourceUsageLive>;
    /** Restore a bucket object version. */
    restoreAppHostingBucketObject(env: AppHostingEnvironment, body: AppHostingBucketObjectRestoreRequest, options?: RequestOptions): Promise<AppHostingBucketObjectRestore>;
    /** List bucket object versions. */
    listAppHostingBucketVersions(env: AppHostingEnvironment, query?: AppHostingBucketVersionQuery, options?: RequestOptions): Promise<AppHostingBucketObjectVersionPage>;
    /** List retained database backup sources. */
    listAppHostingDatabaseBackupSources(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingDatabaseBackupSourceList>;
    /** Refresh retained database backup sources. */
    refreshAppHostingDatabaseBackupSources(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingDatabaseBackupSourceList>;
    /**
     * Export the app's database.
     * @param sourceId Native backup source ID from database-backup-sources; omit for an ad-hoc live dump.
     */
    requestDatabaseExport(env: AppHostingEnvironment, sourceId?: string, options?: RequestOptions): Promise<AppHostingDatabaseExport>;
    /** List the app's database exports. */
    databaseExports(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingDatabaseExportList>;
    /**
     * Take a link to a database export.
     * @param exportId An export of this app's database.
     */
    downloadDatabaseExport(env: AppHostingEnvironment, exportId: string, options?: RequestOptions): Promise<AppHostingDatabaseExportDownload>;
    /** Restore the app's database from an export. */
    requestAppHostingDatabaseRestore(env: AppHostingEnvironment, body: AppHostingDatabaseRestoreRequest, options?: RequestOptions): Promise<AppHostingDatabaseRestore>;
    /**
     * Read a database restore's state.
     * @param restoreId A restore of this app's database.
     */
    getAppHostingDatabaseRestore(env: AppHostingEnvironment, restoreId: string, options?: RequestOptions): Promise<AppHostingDatabaseRestore>;
    /** Ensure an organisation database. */
    ensureAppHostingOrgDatabase(env: AppHostingEnvironment, organisationUuid: string, options?: RequestOptions): Promise<AppHostingOrgDatabase>;
    /** List organisation databases. */
    listAppHostingOrgDatabases(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingOrgDatabaseList>;
    /**
     * Migrate every organisation database.
     * @param releaseVersion Omitted means the environment's current release.
     */
    startAppHostingOrgDatabaseFleetMigration(env: AppHostingEnvironment, releaseVersion?: string, options?: RequestOptions): Promise<AppHostingFleetMigration>;
    /**
     * Read a fleet migration.
     * @param migrationUuid Fleet migration UUID.
     */
    getAppHostingOrgDatabaseFleetMigration(env: AppHostingEnvironment, migrationUuid: string, options?: RequestOptions): Promise<AppHostingFleetMigration>;
    /**
     * Retry a fleet migration.
     * @param migrationUuid Fleet migration UUID.
     */
    retryAppHostingOrgDatabaseFleetMigration(env: AppHostingEnvironment, migrationUuid: string, options?: RequestOptions): Promise<AppHostingFleetMigration>;
    /**
     * Read an organisation database.
     * @param organisationUuid Organisation UUID.
     */
    getAppHostingOrgDatabase(env: AppHostingEnvironment, organisationUuid: string, options?: RequestOptions): Promise<AppHostingOrgDatabase>;
    /**
     * Restore an organisation database.
     * @param organisationUuid Organisation UUID.
     */
    restoreAppHostingOrgDatabase(env: AppHostingEnvironment, organisationUuid: string, body: AppHostingOrgDatabaseRestoreRequest, options?: RequestOptions): Promise<AppHostingScopedDatabaseRestore>;
    /**
     * Retire an organisation database.
     * @param organisationUuid Organisation UUID.
     */
    retireAppHostingOrgDatabase(env: AppHostingEnvironment, organisationUuid: string, body: AppHostingOrgDatabaseRetireRequest, options?: RequestOptions): Promise<AppHostingOrgDatabase>;
}
