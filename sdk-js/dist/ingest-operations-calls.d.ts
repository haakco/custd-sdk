import { type ApiRequester, type CompanyRequestOptions, type RequestOptions } from "./request.js";
/** Approval. */
export type CleanupApproval = {
    identity: string;
    expiresAt: string;
};
/** Cleanup job. */
export type CleanupJob = {
    jobId: number;
    jobUuid: string;
    status: CleanupJobStatus;
    tenantSlug: string;
    scopeHash: string;
    holdKind: string;
    approval: CleanupApproval;
    items: CleanupJobItem[];
    createdAt: string;
    failureReason?: string;
};
/** Cleanup job item. */
export type CleanupJobItem = {
    id: number;
    jobId: number;
    phase: string;
    dataClass: string;
    storagePrefix: string;
    selectedCount: number;
    selectedBytes: number;
    deletedCount: number;
    verifiedCount: number;
    status: CleanupJobItemStatus;
    failureReason?: string;
    objectProgress?: CleanupObjectProgress;
};
/** Cleanup job item status. */
export type CleanupJobItemStatus = "selected" | "running" | "completed" | "failed" | "quarantined";
/** Cleanup job list response. */
export type CleanupJobList = {
    jobs: CleanupJob[];
};
/** Cleanup job proof. */
export type CleanupJobProof = {
    jobUuid: string;
    status: CleanupJobProofStatus;
    /** The deletion proof the job recorded when it completed. */
    proof: Record<string, unknown>;
};
/** Cleanup job proof status. */
export type CleanupJobProofStatus = "completed";
/** Cleanup job status. */
export declare const CLEANUP_JOB_STATUSES: {
    readonly dryRun: "dry_run";
    readonly queued: "queued";
    readonly running: "running";
    readonly completed: "completed";
    readonly failed: "failed";
};
/** Cleanup job status. */
export type CleanupJobStatus = (typeof CLEANUP_JOB_STATUSES)[keyof typeof CLEANUP_JOB_STATUSES];
/** Cleanup object progress. */
export type CleanupObjectProgress = {
    sourceKind: string;
    cursorDirection: string;
    cursorId: number;
    batchNumber: number;
    ledgerSelectedCount: number;
    providerAcknowledgedCount: number;
    providerRequestCount: number;
    providerFailureCount: number;
    selectedBytes: number;
    retryCount: number;
    pendingBatchKeyCount: number;
    lastProgressAt: string;
    version: number;
    cursorReceivedAt?: string;
    lastBatchIdentity?: string;
    pendingBatchAttemptCount?: number;
    pendingBatchIdentity?: string;
    pendingBatchTerminal?: boolean;
};
/** Cleanup plan. */
export type CleanupPlan = {
    planUuid: string;
    mode: string;
    status: string;
    selectedRows: number;
    selectedObjects: number;
    estimatedBytes: number;
    scope: CleanupPlanScope;
    createdAt?: string;
    items?: CleanupPlanItem[];
    reason?: string;
};
/** Cleanup plan create request. */
export type CleanupPlanCreateRequest = {
    mode: CleanupMode;
    dryRun: boolean;
    /** At least 1 item. */
    approvedS3Prefixes: string[];
    approvedBy?: string;
    endedAt?: string;
    eventTypeSlug?: string;
    /** Omitted means false. */
    execute?: boolean;
    jetStream?: CleanupJetStreamSelection[];
    reason?: string;
    startedAt?: string;
};
/** Cleanup plan create request mode. */
export declare const CLEANUP_MODES: {
    readonly generatedData: "generated-data";
};
/** Cleanup plan create request mode. */
export type CleanupMode = (typeof CLEANUP_MODES)[keyof typeof CLEANUP_MODES];
/** Cleanup plan item. */
export type CleanupPlanItem = {
    phase: string;
    dataClass: string;
    selectedCount: number;
    selectedBytes: number;
    executionStatus?: string;
    storagePrefix?: string;
};
/** Cleanup plan jet stream selection. */
export type CleanupJetStreamSelection = {
    stream: string;
    consumers?: string[];
    executionStatus?: string;
};
/** Cleanup plan list response. */
export type CleanupPlanList = {
    plans: CleanupPlan[];
};
/** Cleanup plan scope. */
export type CleanupPlanScope = {
    mode: string;
    approvedS3Prefixes: string[];
    endedAt?: string;
    eventTypeSlug?: string;
    jetStream?: CleanupJetStreamSelection[];
    jetStreamExecution?: string;
    reason?: string;
    startedAt?: string;
    tenantSlug?: string;
};
/** Integrity check response. */
export type IngestIntegrityResult = {
    checkedCount: number;
    orphanedUUIDs: string[];
};
/** Reprocess outcome. */
export type IngestReprocessOutcome = {
    uuid: string;
    success: boolean;
    error?: string;
};
/** Reprocess response. */
export type IngestReprocessResult = {
    processed: number;
    succeeded: number;
    failed: number;
    outcomes: IngestReprocessOutcome[];
};
/** Retention cleanup response. */
export type IngestCleanupResult = {
    deletedRaw: number;
    deletedRejected: number;
};
/** Account response. */
export type IngestAccount = {
    companySlug: string;
    email: string;
    roles: string[];
    permissions: string[];
    companyName?: string;
    effectiveCompanySlug?: string;
    principalKind?: string;
    scopes?: string[];
    userUuid?: string;
};
/** Alert. */
export type IngestMonitoringAlert = {
    id: string;
    type: string;
    title: string;
    message: string;
};
/** Buffer snapshot. */
export type IngestBufferState = {
    jetstream: IngestJetStreamState;
    segments: IngestSegmentState;
    compaction: IngestWorkerState;
    rollups: IngestWorkerState;
    s3: IngestObjectStorageState;
};
/** Cleanup approval. */
export type IngestCleanupApproval = {
    /** Must be in the future. */
    expiresAt: string;
};
/** Cleanup jet stream. */
export type IngestCleanupJetStream = {
    stream: string;
    consumers?: string[];
};
/** Cleanup job request. */
export type CleanupJobCreateRequest = {
    /** At least 1 item. */
    approvedS3Prefixes: string[];
    /** At least 1 item. */
    jetStream: IngestCleanupJetStream[];
    approval: IngestCleanupApproval;
    mode?: CleanupMode;
    reason?: string;
    /** An operator may leave it to X-Custd-Effective-Company. */
    tenantSlug?: string;
};
/** Database pool state. */
export type IngestDatabasePoolState = {
    available: boolean;
    active: number;
    waiting: number;
    walBytes: number;
    writeStatements: IngestTopStatement[];
    tableSizes?: IngestTableSize[];
    topStatements?: IngestTopStatement[];
    waitEvents?: IngestWaitEvent[];
};
/** Database state. */
export type IngestDatabaseState = {
    core: IngestDatabasePoolState;
    raw: IngestDatabasePoolState;
};
/** Diagnostics snapshot. */
export type IngestDiagnosticsSnapshot = {
    status: IngestHealthStatus;
    generatedAt: string;
    ingest: IngestDiagnosticsIngestState;
    buffers: IngestBufferState;
    database: IngestDatabaseState;
    segments: IngestSegmentState;
    reporting: IngestReportingState;
    silentDrops: IngestSilentDrops;
    pipeline: IngestPipelineStage[];
};
/** Diagnostics snapshot status. */
export type IngestHealthStatus = "healthy" | "degraded" | "failing" | "unknown";
/** measured counts the records now instead of using recent totals. */
export type IngestMonitoringCounters = "measured";
/** Ingest snapshot. */
export type IngestDiagnosticsIngestState = {
    available: boolean;
    requestRatePerSecond: number;
    statusCounts: IngestStatusCounts;
    p95LatencyMs: number;
    activeRequests: number;
};
/** Jet stream consumer state. */
export type IngestJetStreamConsumerState = {
    numWaiting: number;
    maxAckPending: number;
    ackPendingUtilization: number;
    slowConsumer: boolean;
    deliveredStreamSequence: number;
    deliveredConsumerSequence: number;
    ackFloorStreamSequence: number;
    ackFloorConsumerSequence: number;
    sequenceGap: number;
};
/** Jet stream input. */
export type IngestJetStreamState = {
    available: boolean;
    pending: number;
    ackPending: number;
    redelivered: number;
    consumerActive: boolean;
    retentionSecondsLeft: number;
    streamState: IngestJetStreamStreamState;
    consumerState: IngestJetStreamConsumerState;
    consumer?: string;
    stream?: string;
};
/** Jet stream stream cluster. */
export type IngestJetStreamCluster = {
    replicaCount: number;
    replicated: boolean;
    allReplicasCurrent: boolean;
    leader?: string;
};
/** Jet stream stream state. */
export type IngestJetStreamStreamState = {
    messages: number;
    bytes: number;
    subjects: number;
    cluster: IngestJetStreamCluster;
};
/** Monitoring summary. */
export type IngestMonitoringSummary = {
    event_segments_verified_rows_total: number;
    ingest_errors_total: number;
    ingest_requests_total: number;
    raw_events_landed_total: number;
    /** Counted by the answering server for every company. */
    raw_landing_s3_upload_failures_total: number;
    /** Counted by the answering server for every company. */
    raw_storage_s3_total: number;
};
/** Pipeline stage. */
export type IngestPipelineStage = {
    name: string;
    status: IngestHealthStatus;
    headline: string;
    detailKey: string;
    progress?: IngestStageProgress;
};
/** Reporting input. */
export type IngestReportingState = {
    available: boolean;
    freshSource: string;
    archiveSource: string;
    missingWindows: number;
};
/** Rollup scheduler input. */
export type IngestRollupSchedulerState = {
    intervalSeconds: number;
    nextRunAt: string;
    leaderWorkerId: string;
    queuedRuns: number;
    runningRuns: number;
    failedRuns: number;
    queuedJobs: number;
    claimedJobs: number;
    failedJobs: number;
    latestRunStatus: string;
};
/** S 3 input. */
export type IngestObjectStorageState = {
    available: boolean;
    acceptedRawLandingPending: number;
    acceptedRawLandingOldestPendingAgeSeconds: number;
    acceptedRawLandingFailedObjects: number;
    acceptedRawLandingConsolidationEligibleWindows: number;
    acceptedRawLandingConsolidationSourceObjects: number;
    acceptedRawLandingConsolidationEstimatedObjectReduction: number;
    acceptedRawLandingS3UploadFailuresTotal: number;
    acceptedRawLandingObjectGroupsPerSecond: number;
    acceptedRawLandingUploadDurationMs: number;
    acceptedRawLandingVerificationDurationMs: number;
    acceptedRawLandingDBMetadataDurationMs: number;
    acceptedRawLandingObjectGroupSizeAverage: number;
    acceptedRawLandingObjectGroupSizeMax: number;
    acceptedRawLandingObjectLimiterSaturation: number;
};
/** Segment input. */
export type IngestSegmentState = {
    available: boolean;
    pending: number;
    verified: number;
    failed: number;
    oldestPendingAgeSeconds: number;
    compactedVerified: number;
    compactedFailed: number;
    rollupVerified: number;
    rollupFailed: number;
    compactionEligibleSources: number;
    compactionEstimatedObjectReduction: number;
    eventsLastFailureUnix: number;
    eventsLastVerifiedUnix: number;
};
/** Silent drops input. */
export type IngestSilentDrops = {
    dropRatePerSecond: number;
};
/** Stage progress. */
export type IngestStageProgress = {
    classification: IngestStageProgressClassification;
    depth: number;
    drainRatePerSecond?: number;
    etaSeconds?: number;
    note?: string;
    retentionExpirySeconds?: number;
};
/** Stage progress classification. */
export type IngestStageProgressClassification = "recovering" | "growing" | "steady" | "idle" | "disabled" | "unknown";
/** Status counts. */
export type IngestStatusCounts = {
    "2xx": number;
    "4xx": number;
    "5xx": number;
};
/** System monitoring summary. */
export type SystemMonitoringSummary = {
    generatedAt: string;
    totals: Record<string, number>;
    topTenants: SystemMonitoringTenant[];
};
/** System monitoring tenant. */
export type SystemMonitoringTenant = {
    companySlug: string;
    companyName: string;
    rankReason: SystemMonitoringRankReason;
    attributedStorageBytes: number;
    effectiveLimitBytes: number;
    percentUsed: number;
    rejectedEvents?: number;
};
/** System monitoring tenant rank reason. */
export type SystemMonitoringRankReason = "largest-storage" | "most-rejects";
/** Table size. */
export type IngestTableSize = {
    tableName: string;
    rowEstimate: number;
    totalBytes: number;
    tableBytes: number;
    indexBytes: number;
};
/** Top statement. */
export type IngestTopStatement = {
    query: string;
    calls: number;
    totalExecMs: number;
    meanExecMs: number;
    rowsReturned: number;
    walBytes: number;
};
/** Wait event. */
export type IngestWaitEvent = {
    type: string;
    event: string;
    count: number;
};
/** Worker input. */
export type IngestWorkerState = {
    available: boolean;
    enabled: boolean;
    backlog: number;
    lagSeconds: number;
    failed: number;
    lastSuccessUnix: number;
    lastFailureUnix: number;
    lastFailureReason: string;
    scheduler?: IngestRollupSchedulerState;
};
/** What `monitoringAlerts` returns. */
export type IngestMonitoringAlertList = {
    alerts: IngestMonitoringAlert[];
};
/** Ingest health, diagnostics, cleanup jobs and reprocessing. */
export declare class IngestOperationsCalls {
    protected readonly request: ApiRequester;
    constructor(request: ApiRequester);
    /** Delete expired raw and rejected events. */
    cleanup(options?: RequestOptions): Promise<IngestCleanupResult>;
    /** Create a cleanup plan. */
    createCleanupPlan(body: CleanupPlanCreateRequest, options?: RequestOptions): Promise<CleanupPlan>;
    /** List cleanup plans. */
    listCleanupPlans(options?: RequestOptions): Promise<CleanupPlanList>;
    /** Check raw events against accepted landings. */
    checkIntegrity(options?: RequestOptions): Promise<IngestIntegrityResult>;
    /** List cleanup jobs. */
    listCleanupJobs(options?: CompanyRequestOptions): Promise<CleanupJobList>;
    /**
     * Cancel a cleanup job.
     * @param uuid Cleanup job UUID.
     */
    cancelCleanupJob(uuid: string, options?: CompanyRequestOptions): Promise<CleanupJob>;
    /**
     * Get a cleanup job's deletion proof.
     * @param uuid Cleanup job UUID.
     */
    getCleanupJobProof(uuid: string, options?: CompanyRequestOptions): Promise<CleanupJobProof>;
    /** Reprocess rejected events. */
    reprocess(options?: RequestOptions): Promise<IngestReprocessResult>;
    /** Get buffer diagnostics. */
    getDiagnosticsBuffers(options?: RequestOptions): Promise<IngestDiagnosticsSnapshot>;
    /** Get database diagnostics. */
    getDiagnosticsDatabase(options?: RequestOptions): Promise<IngestDiagnosticsSnapshot>;
    /** Get ingest diagnostics. */
    getDiagnosticsIngest(options?: RequestOptions): Promise<IngestDiagnosticsSnapshot>;
    /** Get reporting diagnostics. */
    getDiagnosticsReporting(options?: RequestOptions): Promise<IngestDiagnosticsSnapshot>;
    /** Get event segment diagnostics. */
    getDiagnosticsSegments(options?: RequestOptions): Promise<IngestDiagnosticsSnapshot>;
    /** List the company's ingest alerts. */
    monitoringAlerts(options?: RequestOptions): Promise<IngestMonitoringAlertList>;
    /**
     * Get the company's ingest counters.
     * @param counters measured counts the records now instead of using recent totals.
     */
    monitoringSummary(counters?: IngestMonitoringCounters, options?: RequestOptions): Promise<IngestMonitoringSummary>;
    /** Get platform-wide ingest totals and busiest companies. */
    systemMonitoringSummary(options?: RequestOptions): Promise<SystemMonitoringSummary>;
    /** Start a generated-data cleanup job. */
    createCleanupJob(body: CleanupJobCreateRequest, options?: CompanyRequestOptions): Promise<CleanupJob>;
    /**
     * Get a cleanup job.
     * @param uuid Cleanup job UUID.
     */
    getCleanupJob(uuid: string, options?: CompanyRequestOptions): Promise<CleanupJob>;
    /** Get the signed-in account. */
    account(options?: RequestOptions): Promise<IngestAccount>;
}
