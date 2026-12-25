import { type ApiRequester, type RequestOptions } from "./request.js";
/** Approve mcp approval request. */
export type ApproveMCPApprovalRequest = {
    /** Secret: never log it. */
    proof: string;
};
/** Auth directory store erase approval. */
export type DirectoryStoreEraseApproval = {
    /** The directory store ref, for example kratos-dir-3. */
    ref: string;
    /** The store's lifecycle state. */
    state: DirectoryStoreEraseApprovalState;
    /** The earliest time the worker erases the store. */
    eraseAfter: string;
    /** When the approval was recorded. */
    approvedAt: string;
};
/** The store's lifecycle state. */
export type DirectoryStoreEraseApprovalState = "stopped";
/** Bootstrap status. */
export type ClientBootstrapStatus = {
    /** At most 64 characters. */
    tenantSlug: string;
    state: ClientBootstrapState;
    observedAt: string;
    provenance: ClientBootstrapProvenance;
    retryability: ClientBootstrapStatusRetryability;
    nextAction: ClientBootstrapNextAction;
    /** At most 16 items. */
    warnings?: ClientBootstrapWarning[];
};
/** Bootstrap status retryability. */
export type ClientBootstrapStatusRetryability = "none" | "bounded";
/** Bootstrap status state. */
export type ClientBootstrapState = "ready" | "attention_required" | "suspended";
/** Client bootstrap proof. */
export type ClientBootstrapProof = {
    kind: ClientBootstrapProofKind;
    /** At most 512 characters. */
    value: string;
    observedAt: string;
};
/** Client bootstrap proof kind. */
export type ClientBootstrapProofKind = "dns_txt" | "email_link";
/** Client bootstrap submit request. */
export type ClientBootstrapSubmitRequest = {
    /** At most 254 characters. */
    contactEmail?: string;
    /** At most 280 characters. */
    note?: string;
    /** At most 8 items. */
    proofs?: ClientBootstrapProof[];
};
/** Desired state diagnostics. */
export type DesiredStateDiagnostics = {
    backlog?: number;
    exhaustedTotal?: number;
    oldestPendingAgeSeconds?: number;
    terminalTotal?: number;
};
/** Failed job. */
export type FailedJob = {
    jobId: number;
    queue: string;
    kind: string;
    attempts: number;
    maxAttempts: number;
    failedAt: string;
};
/** Job retry receipt. */
export type JobRetryReceipt = {
    jobId: number;
};
/** Job status response. */
export type JobStatusResponse = {
    queueCounts: JobQueueCount[];
    recentFailures: FailedJob[];
    outboxes: JobOutboxStatus[];
    realtimeEvents: number;
};
/** Mcp approval. */
export type MCPApproval = {
    request: MCPApprovalRequest;
    names: MCPApprovalName[];
    uuid: string;
    status: MCPApprovalStatus;
    operation: MCPApprovalOperation;
    askedBy: MCPApprovalParty;
    createdAt: string;
    expiresAt: string;
    company?: MCPApprovalCompany;
};
/** Mcp approval company. */
export type MCPApprovalCompany = {
    slug: string;
    name: string;
};
/** Mcp approval header. */
export type MCPApprovalHeader = {
    name: string;
    value: string;
};
/** Mcp approval list. */
export type MCPApprovalList = {
    approvals: MCPApprovalSummary[];
};
/** Mcp approval name. */
export type MCPApprovalName = {
    id: string;
    kind: string;
    name: string;
    detail?: string;
};
/** Mcp approval operation. */
export type MCPApprovalOperation = {
    id: string;
    summary: string;
    ask: MCPApprovalOperationAsk;
};
/** Mcp approval operation ask. */
export type MCPApprovalOperationAsk = "platform" | "money" | "customer_mail" | "deletion";
/** Mcp approval party. */
export type MCPApprovalParty = {
    name: string;
    app: string;
    clientId: string;
    isMachine: boolean;
    email?: string;
};
/** Mcp approval proof start. */
export type MCPApprovalProofStart = {
    /** Secret: never log it. */
    confirmUrl: string;
    expiresAt: string;
};
/** Mcp approval request. */
export type MCPApprovalRequest = {
    method: string;
    path: string;
    headers: MCPApprovalHeader[];
    body?: string;
    query?: string;
};
/** Mcp approval status. */
export type MCPApprovalStatus = "waiting" | "approved" | "refused" | "used" | "expired";
/** Mcp approval summary. */
export type MCPApprovalSummary = {
    uuid: string;
    status: MCPApprovalSummaryStatus;
    operation: MCPApprovalOperation;
    askedBy: MCPApprovalParty;
    createdAt: string;
    expiresAt: string;
    company?: MCPApprovalCompany;
};
/** Mcp approval summary status. */
export type MCPApprovalSummaryStatus = "waiting" | "approved" | "refused" | "used" | "expired";
/** Next action hint. */
export type ClientBootstrapNextAction = {
    action: ClientBootstrapNextActionAction;
    /** 1 to 16. */
    maxRetries?: number;
    /** 0 to 3600. */
    pollAfterSeconds?: number;
};
/** Next action hint action. */
export type ClientBootstrapNextActionAction = "none" | "poll" | "retry" | "rotate" | "escalate";
/** Operational backlog summary. */
export type OperationalBacklogSummary = {
    depth: number;
    classification: string;
};
/** Operational stage summary. */
export type OperationalStageSummary = {
    status: SystemHealthStatus;
    reason?: string;
};
/** Operational stage summary status. */
export type SystemHealthStatus = "healthy" | "degraded" | "failing" | "unknown";
/** Operational summary. */
export type OperationalSummary = {
    status: SystemHealthStatus;
    received: OperationalStageSummary;
    durable: OperationalStageSummary;
    queryable: OperationalStageSummary;
    backlog: OperationalBacklogSummary;
};
/** Outbox status. */
export type JobOutboxStatus = {
    name: string;
    pending: number;
    failed: number;
    /** Safe reason from the latest retry still pending in the notification outbox. */
    lastRetryReason?: JobOutboxRetryReason;
    /** Creation time of the oldest pending notification delivery. */
    oldestPendingAt?: string;
};
/** Safe reason from the latest retry still pending in the notification outbox. */
export type JobOutboxRetryReason = "provider_transient" | "authentication_rejected" | "tls_failure" | "connection_failure" | "sender_rejected" | "recipient_rejected" | "unclassified_retry";
/** Provenance. */
export type ClientBootstrapProvenance = {
    /** 1 to 128 characters. */
    owner: string;
    /** At most 128 characters. */
    generation?: string;
    /** At most 128 characters. */
    sourceUrn?: string;
    watermark?: string;
};
/** Queue count. */
export type JobQueueCount = {
    queue: string;
    kind: string;
    state: string;
    count: number;
    oldestWaitingAt?: string;
};
/** Scheduled task detail response. */
export type ScheduledTaskDetail = {
    task: ScheduledTaskSummary;
    runs: ScheduledTaskRunDetail[];
};
/** Scheduled task list item. */
export type ScheduledTaskListItem = {
    taskName: string;
    displayName: string;
    description: string;
    ownerService: string;
    enabled: boolean;
    scheduleKind: string;
    scheduleExpression: string;
    timezone: string;
    overlapPolicy: string;
    lockBackend: string;
    timeoutSeconds: number;
    manualRunsAllowed: boolean;
    forceRunsAllowed: boolean;
    queuedRuns: number;
    runningRuns: number;
    failedRuns: number;
    latestRun?: ScheduledTaskRunSummary;
    nextRunAt?: string;
};
/** Scheduled task list run summary. */
export type ScheduledTaskRunSummary = {
    runUuid: string;
    taskName: string;
    scheduledFor: string;
    durationMs: number;
    trigger: string;
    status: string;
    itemsTotal: number;
    itemsCompleted: number;
    itemsFailed: number;
    completedAt?: string;
    failureReason?: string;
    startedAt?: string;
    workerId?: string;
};
/** Scheduled task list view response. */
export type ScheduledTaskListResponse = {
    tasks: ScheduledTaskListItem[];
};
/** Scheduled task run request. */
export type ScheduledTaskRunRequest = {
    /** Omitted means false. */
    force?: boolean;
};
/** Scheduled task run response. */
export type ScheduledTaskRunResponse = {
    run: ScheduledTaskRunSummary;
};
/** Scheduled task run summary. */
export type ScheduledTaskRunDetail = {
    runUuid: string;
    taskName: string;
    scheduledFor: string;
    durationMs: number;
    trigger: string;
    status: string;
    itemsTotal: number;
    itemsCompleted: number;
    itemsFailed: number;
    bytesCompacted?: number;
    bytesRetired?: number;
    completedAt?: string;
    failureReason?: string;
    hackerNewsFailures?: number;
    hackerNewsItems?: number;
    hackerNewsReads?: number;
    jobsCompacted?: number;
    regionalTrendFailures?: number;
    regionalTrendItems?: number;
    regionalTrendReads?: number;
    rowsCompacted?: number;
    sourcesRetired?: number;
    startedAt?: string;
    workerId?: string;
};
/** Scheduled task summary. */
export type ScheduledTaskSummary = {
    taskName: string;
    displayName: string;
    description: string;
    ownerService: string;
    enabled: boolean;
    scheduleKind: string;
    scheduleExpression: string;
    timezone: string;
    overlapPolicy: string;
    lockBackend: string;
    timeoutSeconds: number;
    manualRunsAllowed: boolean;
    forceRunsAllowed: boolean;
    queuedRuns: number;
    runningRuns: number;
    failedRuns: number;
    latestRun?: ScheduledTaskRunDetail;
    nextRunAt?: string;
};
/** System realm capacity. */
export type SystemRealmCapacity = {
    observed: boolean;
    declared: number;
    occupied: number;
    quarantined: number;
    unavailable: number;
    exhausted: boolean;
    reason?: string;
};
/** System stage progress. */
export type SystemStageProgress = {
    classification?: string;
    depth?: number;
    drainRatePerSecond?: number;
    etaSeconds?: number;
    note?: string;
    retentionExpirySeconds?: number;
};
/** System stage signals. */
export type SystemStageSignals = {
    acceptedRawLandingFailed?: number;
    acceptedRawLandingPending?: number;
    acceptedRawLandingUploadFailures?: number;
    ackFloorStreamSequence?: number;
    ackPending?: number;
    ackPendingUtilization?: number;
    compactionBacklog?: number;
    compactionBacklogAgeSeconds?: number;
    consumerActive?: boolean;
    cpuLimitMilli?: number;
    cpuMilli?: number;
    deliveredStreamSequence?: number;
    healthProbeOk?: boolean;
    livenessFlapCount?: number;
    memoryLimitBytes?: number;
    memoryUsageBytes?: number;
    metricsProbeOk?: boolean;
    oomKillCount?: number;
    pending?: number;
    redelivered?: number;
    resourceMetricsOk?: boolean;
    restartCount?: number;
    retentionSecondsLeft?: number;
    rollupBacklog?: number;
    segmentPending?: number;
    slowConsumer?: boolean;
};
/** System stage status. */
export type SystemStageStatus = {
    name: string;
    status: SystemHealthStatus;
    progress?: SystemStageProgress;
    reason?: string;
    signals?: SystemStageSignals;
};
/** System status kp is. */
export type SystemStatusKpis = {
    backlogDepth?: number;
    claimBacklog?: number;
    claimBacklogOldestAgeSeconds?: number;
    desiredState?: DesiredStateDiagnostics;
    eventsPerMinute?: number;
    failedRawLandingObjects?: number;
    invariantViolations?: number;
    rawLandingUploadFailures?: number;
};
/** System status response. */
export type SystemStatus = {
    overallStatus: string;
    generatedAt: string;
    summary: OperationalSummary;
    kpis: SystemStatusKpis;
    stages: SystemStageStatus[];
    storage: SystemStorageStatus;
    topTenants: SystemTenantHotspot[];
    realmCapacity: SystemRealmCapacity;
};
/** System storage status. */
export type SystemStorageStatus = {
    observed: boolean;
    tenantCount: number;
    retainedLogicalBytes: number;
    attributedStorageBytes: number;
    effectiveLimitBytes: number;
    percentUsed: number;
    measuredAt: string;
    reason?: string;
};
/** System tenant hotspot. */
export type SystemTenantHotspot = {
    companySlug: string;
    companyName: string;
    retainedLogicalBytes: number;
    attributedStorageBytes: number;
    effectiveLimitBytes: number;
    percentUsed: number;
    warningState: string;
    claimQueued?: number;
    rankReason?: SystemTenantHotspotRankReason;
    /** Events rejected in the last 24 hours. */
    rejectedEvents?: number;
};
/** System tenant hotspot rank reason. */
export type SystemTenantHotspotRankReason = "largest-storage" | "most-rejects";
/** Warning. */
export type ClientBootstrapWarning = {
    /** 1 to 64 characters. */
    code: string;
    /** At most 512 characters. */
    message: string;
};
/** Sensitive action approvals and their confirmation proofs. */
export declare class SystemAdminClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** List the requests that wait for your approval. */
    listMcpApprovals(options?: RequestOptions): Promise<MCPApprovalList>;
    /**
     * Read one request of an AI tool or a machine.
     * @param approvalUuid Approval UUID.
     */
    getMcpApproval(approvalUuid: string, options?: RequestOptions): Promise<MCPApproval>;
    /**
     * Approve one request, once.
     * @param approvalUuid Approval UUID.
     */
    approveMcpApproval(approvalUuid: string, body: ApproveMCPApprovalRequest, options?: RequestOptions): Promise<MCPApproval>;
    /**
     * Start the passkey or authenticator check for one approval.
     * @param approvalUuid Approval UUID.
     */
    startMcpApprovalProof(approvalUuid: string, options?: RequestOptions): Promise<MCPApprovalProofStart>;
    /**
     * Refuse one request.
     * @param approvalUuid Approval UUID.
     */
    refuseMcpApproval(approvalUuid: string, options?: RequestOptions): Promise<MCPApproval>;
    /** Submit client bootstrap payload. */
    submitBootstrap(body: ClientBootstrapSubmitRequest, options?: RequestOptions): Promise<ClientBootstrapStatus>;
    /** Get client bootstrap status. */
    getBootstrap(options?: RequestOptions): Promise<ClientBootstrapStatus>;
    /** Get system status. */
    status(options?: RequestOptions): Promise<SystemStatus>;
    /** List job and outbox status. */
    listJobs(options?: RequestOptions): Promise<JobStatusResponse>;
    /**
     * Retry a discarded job.
     * @param jobId The ID of a discarded River job. At least 1.
     */
    retryJob(jobId: number, options?: RequestOptions): Promise<JobRetryReceipt>;
    /** List scheduled tasks. */
    listScheduledTasks(options?: RequestOptions): Promise<ScheduledTaskListResponse>;
    /**
     * Get scheduled task.
     * @param taskName Registered scheduled task name.
     */
    getScheduledTask(taskName: string, options?: RequestOptions): Promise<ScheduledTaskDetail>;
    /** Pause scheduled task. */
    pauseScheduledTask(taskName: string, options?: RequestOptions): Promise<void>;
    /** Resume scheduled task. */
    resumeScheduledTask(taskName: string, options?: RequestOptions): Promise<void>;
    /**
     * Run scheduled task now.
     * @param taskName Registered scheduled task name.
     */
    runScheduledTask(taskName: string, body: ScheduledTaskRunRequest, options?: RequestOptions): Promise<ScheduledTaskRunResponse>;
    /**
     * Retry scheduled task run.
     * @param runUuid The failed run to retry.
     */
    retryScheduledTaskRun(runUuid: string, options?: RequestOptions): Promise<ScheduledTaskRunResponse>;
    /**
     * Approve erasing a directory store with no known owner.
     * @param ref The directory store ref, for example kratos-dir-3.
     * @param reason Why the store may be erased; recorded on the audit event. 1 to 512 characters.
     */
    approveDirectoryStoreErase(ref: string, reason: string, options?: RequestOptions): Promise<DirectoryStoreEraseApproval>;
}
