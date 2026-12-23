import { type ApiRequester, type ApiResponder, type RequestOptions } from "./request.js";
import type { PackDashboardDefinition, PackDefinition, RenderedWidgetData, ReportingFilter } from "./shared-types.js";
/** Artifact response. */
export type ReportExportArtifact = {
    id: string;
    artifactKey: string;
    format: ReportExportArtifactFormat;
    filename: string;
    mediaType: string;
    objectBytes: number;
    objectSha256: string;
    fallbackForFormat?: ReportExportArtifactFallbackForFormat;
    rendererVersion?: string;
    warnings?: string[];
};
/** Artifact response fallback for format. */
export type ReportExportArtifactFallbackForFormat = "csv" | "xlsx" | "html" | "pdf" | "svg" | "png" | "parquet" | "manifest";
/** Artifact response format. */
export type ReportExportArtifactFormat = "csv" | "xlsx" | "html" | "pdf" | "svg" | "png" | "parquet" | "manifest";
/** Completed duration report adjustment input. */
export type CompletedRunExportAdjustment = {
    receipt: CompletedRunExportCalculationReceipt;
    transition_uuid: string;
    stream_version: number;
    command_id: string;
    type: string;
    occurred_at: string;
    actor_kind?: string;
    actor_ref?: string;
    allocator_version?: string;
    client_occurred_at?: string;
    current_status?: string;
    previous_status?: string;
    reason?: string;
    schema_version?: string;
    supersedes_transition_id?: string;
};
/** Completed duration report allocation. */
export type CompletedRunExportAllocation = {
    block_uuid: string;
    sequence: number;
    duration_ms: number;
};
/** Completed duration report allocation change. */
export type CompletedRunExportAllocationChange = {
    block_uuid: string;
    from_ms: number;
    to_ms: number;
};
/** Completed duration report annotation input. */
export type CompletedRunExportAnnotation = {
    uuid: string;
    type: string;
    recorded_at: string;
    actor_kind: string;
    action_status?: string;
    actor_ref?: string;
    assignee_ref?: string;
    block_uuid?: string;
    decision_status?: string;
    due_date?: string;
    marker_label?: string;
    redacted_at?: string;
    supersedes_uuid?: string;
    text?: string;
};
/** Completed duration report block input. */
export type CompletedRunExportBlock = {
    block_uuid: string;
    sequence: number;
    semantic_key: string;
    planned_ms: number;
    current_ms: number;
    status: CompletedRunExportBlockStatus;
    outcome: CompletedRunExportBlockOutcome;
    actual_ms?: number;
    allocated_at_start_ms?: number;
    category?: string;
    tags?: string[];
    wall_ended_at?: string;
    wall_started_at?: string;
};
/** Completed duration report block input outcome. */
export type CompletedRunExportBlockOutcome = "completed" | "skipped" | "cancelled" | "not_run" | "censored";
/** Completed duration report block input status. */
export type CompletedRunExportBlockStatus = "completed" | "skipped" | "not_run" | "pending" | "active";
/** Completed duration report calculation receipt. */
export type CompletedRunExportCalculationReceipt = {
    allocator_version?: string;
    changes?: CompletedRunExportAllocationChange[];
    reason?: CompletedRunExportCalculationReceiptReason;
    result?: CompletedRunExportAllocation[];
    source?: CompletedRunExportAllocation[];
    summary?: string;
};
/** Completed duration report calculation receipt reason. */
export type CompletedRunExportCalculationReceiptReason = "late_start" | "early_completion" | "overrun" | "skip" | "completion" | "boundary_change";
/** Completed duration report prediction comparison. */
export type CompletedRunExportPredictionComparison = {
    block_uuid: string;
    method: string;
    method_version: string;
    sample_count: number;
    point_ms: number;
    input_hash: string;
    predicted_at: string;
    absolute_error_ms?: number;
    actual_ms?: number;
    interval_covered?: boolean;
    p10_ms?: number;
    p90_ms?: number;
    warnings?: string[];
};
/** Completed duration report provenance. */
export type CompletedRunExportProvenance = {
    report_version: string;
    input_hash: string;
    generated_at: string;
    corrected: boolean;
    adjustment_count: number;
    annotation_count: number;
    prediction_count: number;
    forecast_evaluation_hash?: string;
    measurement_input_hash?: string;
    measurement_projection_version?: string;
};
/** Completed duration report summary. */
export type CompletedRunExportSummary = {
    run_id: string;
    plan_id: string;
    version_id: string;
    run_status: CompletedRunExportSummaryRunStatus;
    stream_version: number;
    completed_at: string;
    baseline_horizon_ms: number;
    lost_ms: number;
    unused_ms: number;
    overrun_ms: number;
    planned_total_ms: number;
    current_total_ms: number;
    actual_total_ms: number;
    final_variance_ms: number;
    actual_complete: boolean;
    block_count: number;
    actual_block_count: number;
    completed_block_count: number;
    skipped_block_count: number;
    cancelled_block_count: number;
    not_run_block_count: number;
    censored_block_count: number;
    effective_ends_at?: string;
    effective_starts_at?: string;
    executable_horizon_ms?: number;
    scheduled_ends_at?: string;
    scheduled_starts_at?: string;
};
/** Completed duration report summary run status. */
export type CompletedRunExportSummaryRunStatus = "completed" | "cancelled";
/** Completed run export adjustment section. */
export type CompletedRunExportAdjustmentSection = {
    items: CompletedRunExportAdjustment[];
};
/** Completed run export annotations actions section. */
export type CompletedRunExportAnnotationsActionsSection = {
    items: CompletedRunExportAnnotation[];
};
/** Completed run export block section. */
export type CompletedRunExportBlockSection = {
    items: CompletedRunExportBlock[];
};
/** Completed run export identity. */
export type CompletedRunExportIdentity = {
    tenantId: string;
    runId: string;
    planId: string;
    versionId: string;
    packKey: string;
    packGeneration: number;
};
/** Completed run export integrity. */
export type CompletedRunExportIntegrity = {
    sourceInputSha256: string;
    sourceReportSha256: string;
    exportSha256: string;
};
/** Completed run export metadata. */
export type CompletedRunExportMetadata = {
    reportVersion: string;
    generatedAt: string;
    corrected: boolean;
};
/** Completed run export prediction comparison section. */
export type CompletedRunExportPredictionComparisonSection = {
    items: CompletedRunExportPredictionComparison[];
};
/** Completed run export redaction. */
export type CompletedRunExportRedaction = {
    result: CompletedRunExportRedactionResult;
    redactedAnnotationCount: number;
};
/** Completed run export redaction result. */
export type CompletedRunExportRedactionResult = "not_required" | "applied";
/** Completed run export request. */
export type CompletedRunExportRequest = {
    source: CompletedRunExportSource;
    /** 1 to 8 items. */
    formats: ReportingExportFormat[];
    /** At most 128 characters. */
    idempotencyKey?: string;
};
/** Completed run export request formats. */
export type ReportingExportFormat = "csv" | "xlsx" | "html" | "pdf" | "svg" | "png" | "parquet" | "manifest";
/** Completed run export sections. */
export type CompletedRunExportSections = {
    order: string[];
    summary: CompletedRunExportSummary;
    blocks: CompletedRunExportBlockSection;
    adjustments: CompletedRunExportAdjustmentSection;
    annotationsActions: CompletedRunExportAnnotationsActionsSection;
    predictionComparison: CompletedRunExportPredictionComparisonSection;
    provenance: CompletedRunExportProvenance;
};
/** Completed run export source. */
export type CompletedRunExportSource = {
    contractVersion: string;
    identity: CompletedRunExportIdentity;
    sections: CompletedRunExportSections;
    redaction: CompletedRunExportRedaction;
    metadata: CompletedRunExportMetadata;
    integrity: CompletedRunExportIntegrity;
};
/** Create request. */
export type ReportExportCreateRequest = {
    /** 1 to 128 characters. */
    dashboardKey: string;
    /** 1 to 8 items. */
    formats: ReportExportCreateRequestFormats[];
    parameters: ReportingExportParameters;
    /** At most 128 characters. */
    idempotencyKey?: string;
};
/** Create request formats. */
export type ReportExportCreateRequestFormats = "csv" | "xlsx" | "html" | "pdf" | "svg" | "png" | "parquet" | "manifest";
/** Dashboard catalogue entry. */
export type ReportingDashboardCatalogueEntry = {
    key: string;
    title: string;
    description: string;
    group: string;
    defaultRange: string;
    refreshSeconds: number;
    trust: ReportingDashboardCatalogueTrust;
    interactions: ReportingDashboardInteraction[];
    exportFormats: ReportingExportFormat[];
};
/** Dashboard catalogue entry interactions. */
export type ReportingDashboardInteraction = "filter" | "drill_down";
/** Dashboard catalogue response. */
export type ReportingDashboardCatalogue = {
    dashboards: ReportingDashboardCatalogueEntry[];
};
/** Dashboard catalogue trust. */
export type ReportingDashboardCatalogueTrust = {
    serverOwned: boolean;
    tenantScoped: boolean;
};
/** Dashboard generation request. */
export type ReportingDashboardGenerationRequest = {
    /** 1 to 128 characters. */
    dashboardKey: string;
    parameters: ReportingExportParameters;
};
/** Dashboard generation response. */
export type ReportingDashboardGeneration = {
    state: ReportingDashboardGenerationState;
    generationId: string;
    byteLength?: number;
    compression?: string;
    contractVersion?: number;
    datasetRowCounts?: ReportingDatasetRowCount[];
    datasetSchemas?: ReportingSnapshotDatasetSchema[];
    downloadUrl?: string;
    mediaType?: string;
    pollAfterSeconds?: number;
    snapshotSha256?: string;
    urlExpiresAt?: string;
    validUntil?: string;
};
/** Dashboard generation response state. */
export type ReportingDashboardGenerationState = "building" | "ready" | "unavailable";
/** Dataset row count. */
export type ReportingDatasetRowCount = {
    key: string;
    count: number;
};
/** Export query parameters. */
export type ReportingExportParameters = {
    comparison?: ReportingExportParametersComparison;
    /** At most 8 items. */
    filters?: ReportingFilter[];
    /** At most 32 characters. */
    from?: string;
    /** 1 to 10000. */
    maxRows?: number;
    /** 1 to 120. */
    rangeDays?: number;
    /** At most 48 items. */
    selections?: string[];
    /** At most 32 characters. */
    to?: string;
};
/** Export query parameters comparison. */
export type ReportingExportParametersComparison = "previous_period" | "previous_year";
/** Job list response. */
export type ReportExportJobList = {
    exports: ReportExportJob[];
};
/** Job response. */
export type ReportExportJob = {
    id: string;
    packKey: string;
    packGeneration: number;
    dashboardKey: string;
    formats: ReportExportJobFormats[];
    parametersDigest: string;
    state: string;
    progressStage: string;
    queuedAt: string;
    attemptCount: number;
    cleanupState: string;
    cleanupAttempts: number;
    artifacts?: ReportExportArtifact[];
    cancellationReason?: string;
    expiresAt?: string;
    failureCategory?: string;
    failureMessage?: string;
    finishedAt?: string;
    nextAttemptAt?: string;
    nextCleanupAt?: string;
    progressCounters?: ReportExportProgressCounter[];
    snapshotSha256?: string;
    startedAt?: string;
};
/** Job response formats. */
export type ReportExportJobFormats = "csv" | "xlsx" | "html" | "pdf" | "svg" | "png" | "parquet" | "manifest";
/** Next action hint. */
export type PreparedDataNextActionHint = {
    action: PreparedDataNextAction;
    /** 1 to 16. */
    maxRetries?: number;
    /** 0 to 3600. */
    pollAfterSeconds?: number;
};
/** Next action hint action. */
export type PreparedDataNextAction = "none" | "poll" | "retry" | "rotate" | "escalate";
/** Output status. */
export type PreparedDataOutputStatus = {
    outputUuid: string;
    /** At most 64 characters. */
    tenantSlug: string;
    processingState: PreparedDataState;
    availability: PreparedDataAvailability;
    observedAt: string;
    provenance: PreparedDataProvenance;
    retryability: PreparedDataOutputStatusRetryability;
    nextAction: PreparedDataNextActionHint;
    /** At most 16 items. */
    warnings?: PreparedDataWarning[];
    watermark?: string;
};
/** Output status availability. */
export type PreparedDataAvailability = "complete" | "partial" | "stale" | "unavailable";
/** Output status processing state. */
export type PreparedDataState = "accepted" | "processing" | "ready" | "failed";
/** Output status retryability. */
export type PreparedDataOutputStatusRetryability = "none" | "bounded";
/** Prepared data output list response. */
export type PreparedDataOutputList = {
    /** Configured output envelopes visible to the calling tenant. */
    outputs: PreparedDataOutputStatus[];
};
/** Prepared data query envelope. */
export type PreparedDataQueryEnvelope = {
    /** Resolved status of the configured output. */
    output: PreparedDataOutputStatus;
    /** Canonical prepared values selected from the configured output. */
    data: RenderedWidgetData;
};
/** Progress counter. */
export type ReportExportProgressCounter = {
    key: string;
    count: number;
};
/** Provenance. */
export type PreparedDataProvenance = {
    /** 1 to 128 characters. */
    owner: string;
    /** At most 128 characters. */
    generation?: string;
    /** At most 128 characters. */
    sourceUrn?: string;
    watermark?: string;
};
/** Query request. */
export type ReportingQueryRequest = {
    /** 1 to 128 characters. */
    template: string;
    /** 1 to 32 items. */
    metrics: string[];
    comparison?: ReportingQueryRequestComparison;
    countOnly?: boolean;
    /** At most 128 characters. */
    dashboardKey?: string;
    /** At most 32 items. */
    dimensions?: string[];
    /** At most 8 items. */
    filters?: ReportingFilter[];
    /** At most 32 characters. */
    from?: string;
    /** 1 to 10000. */
    maxRows?: number;
    /** 1 to 366. */
    rangeDays?: number;
    /** At most 32 characters. */
    to?: string;
    /** At most 128 characters. */
    widgetKey?: string;
};
/** Query request comparison. */
export type ReportingQueryRequestComparison = "previous_period" | "previous_year";
/** Receipt status. */
export type PreparedDataReceiptStatus = {
    receiptUuid: string;
    /** At most 64 characters. */
    tenantSlug: string;
    processingState: PreparedDataState;
    availability: PreparedDataAvailability;
    observedAt: string;
    provenance: PreparedDataProvenance;
    retryability: PreparedDataReceiptStatusRetryability;
    nextAction: PreparedDataNextActionHint;
    /** At most 16 items. */
    warnings?: PreparedDataWarning[];
    watermark?: string;
};
/** Receipt status retryability. */
export type PreparedDataReceiptStatusRetryability = "none" | "bounded";
/** Reporting draft preview request. */
export type ReportingDraftPreviewRequest = {
    /** Tenant the draft pack is bound to; must match the caller's tenant. */
    tenantSlug: string;
    /** Unpublished reporting pack definition to validate and preview. */
    definition: PackDefinition;
    /** Reporting query to run against the draft definition. */
    query: ReportingQueryRequest;
};
/** Snapshot column. */
export type ReportingSnapshotColumn = {
    key: string;
    label: string;
    type: ReportingSnapshotColumnType;
    nullable: boolean;
    description?: string;
    unit?: string;
};
/** Snapshot column type. */
export type ReportingSnapshotColumnType = "text" | "integer" | "number" | "percentage" | "currency" | "date" | "datetime" | "duration" | "boolean" | "null";
/** Snapshot dataset schema. */
export type ReportingSnapshotDatasetSchema = {
    key: string;
    label: string;
    columns: ReportingSnapshotColumn[];
};
/** Subject insight request. */
export type SubjectInsightRequest = {
    /** 1 to 128 characters. */
    template: string;
    /** 1 to 512 characters. */
    subject: string;
    from?: string;
    /** 1 to 366. */
    rangeDays?: number;
    to?: string;
};
/** Subject insight response. */
export type SubjectInsightResponse = {
    data: RenderedWidgetData;
};
/** Warning. */
export type PreparedDataWarning = {
    /** 1 to 64 characters. */
    code: string;
    /** At most 512 characters. */
    message: string;
};
/** Reporting queries, drafts, exports and packs. */
export declare class ReportingNamespace {
    private readonly request;
    private readonly respond;
    constructor(request: ApiRequester, respond: ApiResponder);
    /** Create dashboard data generation. */
    generateDashboardData(body: ReportingDashboardGenerationRequest, options?: RequestOptions): Promise<ReportingDashboardGeneration>;
    /** List reporting dashboards. */
    dashboards(options?: RequestOptions): Promise<ReportingDashboardCatalogue>;
    /**
     * Get reporting dashboard.
     * @param key Registered dashboard key.
     */
    dashboard(key: string, options?: RequestOptions): Promise<PackDashboardDefinition>;
    /** Preview a query against a draft reporting pack. */
    previewDraft(body: ReportingDraftPreviewRequest, options?: RequestOptions): Promise<RenderedWidgetData>;
    /** Create report export. */
    createExport(body: ReportExportCreateRequest, options?: RequestOptions): Promise<ReportExportJob>;
    /**
     * List report exports.
     * @param limit Most recent exports to return. 1 to 100. Default 20.
     */
    listExports(limit?: number, options?: RequestOptions): Promise<ReportExportJobList>;
    /** Get report export. */
    getExport(exportID: string, options?: RequestOptions): Promise<ReportExportJob>;
    /** Download report export artifact. */
    downloadExport(exportID: string, artifactID: string, options?: RequestOptions): Promise<Uint8Array>;
    /**
     * Cancel report export.
     * @param reason At most 256 characters.
     */
    cancelExport(exportId: string, reason?: string, options?: RequestOptions): Promise<ReportExportJob>;
    /** Run exact-subject insight. */
    subjectInsight(body: SubjectInsightRequest, options?: RequestOptions): Promise<SubjectInsightResponse>;
    /** List prepared-data outputs. */
    outputs(options?: RequestOptions): Promise<PreparedDataOutputList>;
    /**
     * Get prepared-data output.
     * @param outputUuid Custd-assigned output UUID.
     */
    output(outputUuid: string, options?: RequestOptions): Promise<PreparedDataOutputStatus>;
    /**
     * Run prepared-data output query.
     * @param outputUuid Custd-assigned output UUID.
     */
    queryOutput(outputUuid: string, body: ReportingQueryRequest, options?: RequestOptions): Promise<PreparedDataQueryEnvelope>;
    /** Run reporting query. */
    query(body: ReportingQueryRequest, options?: RequestOptions): Promise<RenderedWidgetData>;
    /**
     * Get prepared-data receipt.
     * @param receiptUuid Custd-assigned receipt UUID.
     */
    receipt(receiptUuid: string, options?: RequestOptions): Promise<PreparedDataReceiptStatus>;
    /** Create completed-run report export. */
    createCompletedRunExport(body: CompletedRunExportRequest, options?: RequestOptions): Promise<ReportExportJob>;
}
