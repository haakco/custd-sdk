import { type ApiRequester, type CompanyRequestOptions, type RequestOptions } from "./request.js";
/** Allocation. */
export type TimePlanAllocation = {
    blockId: string;
    sequence: number;
    durationMs: number;
};
/** Allocation change. */
export type TimePlanCalculationChange = {
    blockId: string;
    fromMs: number;
    toMs: number;
};
/** Allocation result. */
export type TimePlanAllocationPreview = {
    allocatorVersion: string;
    horizonMs: number;
    allocations: TimePlanAllocation[];
};
/** Annotation. */
export type TimePlanAnnotation = {
    uuid: string;
    runUuid: string;
    type: TimePlanAnnotationType;
    recordedAt: string;
    actorKind: string;
    actorRef: string;
    actionStatus?: string;
    assigneeRef?: string;
    decisionStatus?: string;
    dueDate?: string;
    markerLabel?: string;
    redactedAt?: string;
    redactionReason?: string;
    runBlockUuid?: string;
    supersedesUuid?: string;
    text?: string;
};
/** Annotation input. */
export type TimePlanAnnotationInput = {
    type: TimePlanAnnotationInputType;
    actionStatus?: string;
    assigneeRef?: string;
    decisionStatus?: string;
    dueDate?: string;
    markerLabel?: string;
    runBlockUuid?: string;
    text?: string;
};
/** Annotation input type. */
export type TimePlanAnnotationInputType = "note" | "marker" | "decision" | "action";
/** Annotation list response. */
export type TimePlanAnnotationListResponse = {
    annotations: TimePlanAnnotation[];
};
/** Annotation schema. */
export type TimePlanAnnotationSchema = {
    /** At most 4 items. No repeated items. */
    allowedTypes?: TimePlanAnnotationType[];
    /** At most 6 items. No repeated items. */
    fields?: TimePlanAnnotationField[];
};
/** Annotation schema allowed types. */
export type TimePlanAnnotationType = "note" | "marker" | "decision" | "action";
/** Annotation schema fields. */
export type TimePlanAnnotationField = "text" | "markerLabel" | "decisionStatus" | "assigneeRef" | "dueDate" | "actionStatus";
/** Calculation receipt. */
export type TimePlanCalculationReceipt = {
    allocatorVersion: string;
    summary: string;
    source: TimePlanAllocation[];
    result: TimePlanAllocation[];
    changes: TimePlanCalculationChange[];
    reason?: TimePlanCalculationReceiptReason;
};
/** Calculation receipt reason. */
export type TimePlanCalculationReceiptReason = "late_start" | "early_completion" | "overrun" | "skip" | "completion" | "boundary_change";
/** Command request. */
export type TimePlanCommandRequest = {
    commandId: string;
    idempotencyKey: string;
    expectedVersion: number;
    type: TimePlanCommandRequestType;
    blockId?: string;
    boundaryEndsAt?: string;
    clientOccurredAt?: string;
    corrected?: TimePlanCorrectedCommand;
    reason?: string;
    scheduledEndsAt?: string;
    scheduledStartsAt?: string;
    startPolicy?: TimePlanCommandRequestStartPolicy;
    supersedesTransitionUuid?: string;
};
/** Command request start policy. */
export type TimePlanCommandRequestStartPolicy = "full_duration" | "fit_scheduled_window";
/** Command request type. */
export type TimePlanCommandRequestType = "schedule_run" | "start_run" | "start_block" | "complete_block" | "skip_block" | "change_boundary" | "complete_run" | "cancel_run" | "append_correction";
/** Command result. */
export type TimePlanCommandResult = {
    transitionUuid: string;
    projection: TimePlanRun;
    receipt: TimePlanCalculationReceipt;
    duplicate: boolean;
};
/** Completed duration report. */
export type TimePlanCompletedDurationReport = {
    tenant_id: string;
    summary: TimePlanReportSummary;
    blocks: TimePlanReportBlock[];
    adjustments: TimePlanReportAdjustment[];
    annotations: TimePlanReportAnnotation[];
    prediction_comparisons: TimePlanReportPredictionComparison[];
    provenance: TimePlanReportProvenance;
};
/** Completed duration report adjustment input. */
export type TimePlanReportAdjustment = {
    receipt: TimePlanReportCalculationReceipt;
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
export type TimePlanReportAllocation = {
    block_uuid: string;
    sequence: number;
    duration_ms: number;
};
/** Completed duration report allocation change. */
export type TimePlanReportAllocationChange = {
    block_uuid: string;
    from_ms: number;
    to_ms: number;
};
/** Completed duration report annotation input. */
export type TimePlanReportAnnotation = {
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
export type TimePlanReportBlock = {
    block_uuid: string;
    sequence: number;
    semantic_key: string;
    planned_ms: number;
    current_ms: number;
    status: TimePlanReportBlockStatus;
    outcome: TimePlanReportBlockOutcome;
    actual_ms?: number;
    allocated_at_start_ms?: number;
    category?: string;
    tags?: string[];
    wall_ended_at?: string;
    wall_started_at?: string;
};
/** Completed duration report block input outcome. */
export type TimePlanReportBlockOutcome = "completed" | "skipped" | "cancelled" | "not_run" | "censored";
/** Completed duration report block input status. */
export type TimePlanReportBlockStatus = "completed" | "skipped" | "not_run" | "pending" | "active";
/** Completed duration report calculation receipt. */
export type TimePlanReportCalculationReceipt = {
    allocator_version?: string;
    changes?: TimePlanReportAllocationChange[];
    reason?: TimePlanReportCalculationReceiptReason;
    result?: TimePlanReportAllocation[];
    source?: TimePlanReportAllocation[];
    summary?: string;
};
/** Completed duration report calculation receipt reason. */
export type TimePlanReportCalculationReceiptReason = "late_start" | "early_completion" | "overrun" | "skip" | "completion" | "boundary_change";
/** Completed duration report prediction comparison. */
export type TimePlanReportPredictionComparison = {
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
export type TimePlanReportProvenance = {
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
export type TimePlanReportSummary = {
    run_id: string;
    plan_id: string;
    version_id: string;
    run_status: TimePlanReportSummaryRunStatus;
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
export type TimePlanReportSummaryRunStatus = "completed" | "cancelled";
/** Corrected command. */
export type TimePlanCorrectedCommand = {
    type: TimePlanCorrectedCommandType;
    effectiveAt: string;
    blockId?: string;
    boundaryEndsAt?: string;
    startPolicy?: TimePlanCorrectedCommandStartPolicy;
};
/** Corrected command start policy. */
export type TimePlanCorrectedCommandStartPolicy = "full_duration" | "fit_scheduled_window";
/** Corrected command type. */
export type TimePlanCorrectedCommandType = "schedule_run" | "start_run" | "start_block" | "complete_block" | "skip_block" | "change_boundary" | "complete_run" | "cancel_run" | "append_correction";
/** Create run input. */
export type TimePlanRunRequest = {
    planUuid: string;
    scheduledEndsAt?: string;
    scheduledStartsAt?: string;
    versionUuid?: string;
};
/** Created run. */
export type TimePlanCreatedRun = {
    uuid: string;
    planUuid: string;
    versionUuid: string;
    status: string;
    baselineHorizonMs: number;
    blockAllocations: TimePlanAllocation[];
    createdAt: string;
};
/** Definition. */
export type TimePlanDefinition = {
    horizonMs: number;
    blocks: TimePlanDefinitionBlock[];
    annotationSchema?: TimePlanAnnotationSchema;
    /** Omitted means false. */
    autoAdvance?: boolean;
    defaultEndsAt?: string;
    defaultStartsAt?: string;
    redistributionMode?: string;
    thresholdCues?: TimePlanThresholdCue[];
};
/** Definition block. */
export type TimePlanDefinitionBlock = {
    uuid: string;
    semanticKey: string;
    title: string;
    basis: TimePlanAllocationBasis;
    category?: string;
    denominator?: number;
    description?: string;
    durationMs?: number;
    numerator?: number;
    tags?: string[];
    weight?: number;
};
/** Definition block basis. */
export type TimePlanAllocationBasis = "absolute" | "horizon_fraction" | "remainder_weight";
/** Definition math adjustment result. */
export type TimePlanDefinitionMathAdjustment = {
    vectorId: string;
    index: number;
    reason: TimePlanAdjustmentReason;
    horizonMs: number;
    elapsedMs: number;
    actualMs: number;
    remainingMs: number;
    unusedMs: number;
    overrunMs: number;
    markFutureNotRun: boolean;
    allocations: TimePlanAllocation[];
    exactConservation: boolean;
    negativeAllocations: number;
    passed: boolean;
};
/** Definition math adjustment result reason. */
export type TimePlanAdjustmentReason = "late_start" | "early_completion" | "overrun" | "skip" | "completion" | "boundary_change";
/** Definition math allocation result. */
export type TimePlanDefinitionMathAllocation = {
    vectorId: string;
    index: number;
    horizonMs: number;
    allocations: TimePlanAllocation[];
    exactConservation: boolean;
    deterministicTieBreak: boolean;
    negativeAllocations: number;
    passed: boolean;
};
/** Definition math definition result. */
export type TimePlanDefinitionMathDefinition = {
    vectorId: string;
    index: number;
    horizonMs: number;
    blockCount: number;
    allocatedMs: number;
    exactConservation: boolean;
    runtimeVocabularyClean: boolean;
    passed: boolean;
};
/** Definition math proof response. */
export type TimePlanDefinitionMathProof = {
    schemaVersion: string;
    companySlug: string;
    source: string;
    observedAt: string;
    conformanceSchemaVersion: string;
    allocatorVersion: string;
    definitions: TimePlanDefinitionMathDefinition[];
    allocations: TimePlanDefinitionMathAllocation[];
    adjustments: TimePlanDefinitionMathAdjustment[];
    summary: TimePlanDefinitionMathSummary;
};
/** Definition math proof summary. */
export type TimePlanDefinitionMathSummary = {
    initialVectorCount: number;
    adjustmentVectorCount: number;
    vectorCount: number;
    passed: boolean;
    exactConservation: boolean;
    deterministicTieBreak: boolean;
    negativeAllocations: number;
};
/** Duration observation identity. */
export type TimePlanDurationObservation = {
    observationUuid: string;
    idempotencyKey: string;
    runUuid: string;
    blockUuid: string;
    planUuid: string;
    semanticKey: string;
};
/** Duration observation read response. */
export type TimePlanDurationObservationList = {
    runUuid: string;
    nonDeletedCount: number;
    observations: TimePlanDurationObservation[];
};
/** Operational status. */
export type TimePlanOperationalStatus = {
    pendingOutbox: number;
    failedOutbox: number;
    publishedOutbox: number;
    activeRuns: number;
    staleRuns: number;
    checkedAt: string;
    oldestFailureAt?: string;
};
/** Outbox replay request. */
export type TimePlanOutboxReplayRequest = {
    /** 0 to 500. */
    limit?: number;
};
/** Outbox replay response. */
export type TimePlanOutboxReplay = {
    requeued: number;
    requested: number;
    replayedAt: string;
};
/** Plan. */
export type TimePlan = {
    uuid: string;
    planKey: string;
    name: string;
    description: string;
    status: string;
    draftRevision: number;
    definition: TimePlanDefinition;
    updatedAt: string;
};
/** Plan draft input. */
export type TimePlanDraftRequest = {
    planKey: string;
    name: string;
    definition: TimePlanDefinition;
    description?: string;
};
/** Plan list response. */
export type TimePlanListResponse = {
    plans: TimePlan[];
};
/** Prediction snapshot. */
export type TimePlanPredictionSnapshot = {
    runUuid: string;
    snapshotUuid: string;
    blockId: number;
    blockUuid: string;
    method: string;
    methodVersion: string;
    sampleCount: number;
    pointMs: number;
    inputHash: string;
    warnings: string[];
    predictedAt: string;
    p10Ms?: number;
    p90Ms?: number;
    predictionVersionUuid?: string;
};
/** Prediction snapshot list. */
export type TimePlanPredictionSnapshotList = {
    snapshots: TimePlanPredictionSnapshot[];
};
/** Projection loss response. */
export type TimePlanProjectionLoss = {
    runUuid: string;
    deletedRows: number;
    lostAt: string;
};
/** Published version. */
export type TimePlanVersion = {
    uuid: string;
    planUuid: string;
    versionNumber: number;
    definitionHash: string;
    publishedAt: string;
};
/** Published version details. */
export type TimePlanPublishedVersion = {
    uuid: string;
    planUuid: string;
    versionNumber: number;
    definitionHash: string;
    schemaVersion: string;
    allocatorVersion: string;
    publishedAt: string;
    horizonMs: number;
    blockCount: number;
    allocations: TimePlanAllocation[];
};
/** Run block view. */
export type TimePlanRunBlock = {
    uuid: string;
    sequence: number;
    status: string;
    baselineMs: number;
    currentMs: number;
    actualActiveMs: number;
    outcomeCensored: boolean;
    allocatedAtStartMs?: number;
    wallEndedAt?: string;
    wallStartedAt?: string;
};
/** Run repair response. */
export type TimePlanRunRepair = {
    run: TimePlanRun;
    repairedAt: string;
};
/** Run view. */
export type TimePlanRun = {
    uuid: string;
    planUuid: string;
    status: string;
    streamVersion: number;
    baselineHorizonMs: number;
    lostMs: number;
    unusedMs: number;
    overrunMs: number;
    blocks: TimePlanRunBlock[];
    currentBlockUuid?: string;
    effectiveEndsAt?: string;
    effectiveStartsAt?: string;
    executableHorizonMs?: number;
    scheduledEndsAt?: string;
    scheduledStartsAt?: string;
    startPolicy?: TimePlanRunStartPolicy;
};
/** Run view start policy. */
export type TimePlanRunStartPolicy = "full_duration" | "fit_scheduled_window";
/** Threshold cue. */
export type TimePlanThresholdCue = {
    severity: TimePlanThresholdCueSeverity;
    /** Send one trigger. 0 to 10000. */
    remainingFractionBps?: number;
    /** Send one trigger. 0 to 2419200000. */
    remainingMs?: number;
};
/** Threshold cue severity. */
export type TimePlanThresholdCueSeverity = "info" | "warning" | "critical";
/** Time plan annotation redact body. */
export type TimePlanRedactionRequest = {
    /** 1 to 200 characters. */
    reason: string;
};
/** Time plan revise body. */
export type TimePlanDraftRevisionRequest = {
    /** At least 1. */
    expectedRevision: number;
    planKey: string;
    name: string;
    definition: TimePlanDefinition;
    description?: string;
};
/** Time plan revision body. */
export type TimePlanRevisionRequest = {
    /** At least 1. */
    expectedRevision: number;
};
/** Transition history response. */
export type TimePlanHistoryResponse = {
    transitions: TimePlanTransition[];
};
/** Transition view. */
export type TimePlanTransition = {
    uuid: string;
    runUuid: string;
    streamVersion: number;
    commandId: string;
    type: string;
    actorKind: string;
    actorRef: string;
    serverReceivedAt: string;
    currentStatus: string;
    allocatorVersion: string;
    schemaVersion: string;
    receipt: TimePlanCalculationReceipt;
    clientOccurredAt?: string;
    previousStatus?: string;
    reason?: string;
    supersedesTransitionUuid?: string;
};
/** Time plans and their runs. */
export declare class TimePlanAdminClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** Create a time-plan draft. */
    create(companySlug: string, body: TimePlanDraftRequest, options?: RequestOptions): Promise<TimePlan>;
    /**
     * List time plans.
     * @param limit 1 to 200.
     */
    list(companySlug?: string, limit?: number, options?: RequestOptions): Promise<TimePlanListResponse>;
    /** Run source-owned time-plan definition math proof. */
    getDefinitionMathProof(companySlug?: string, options?: RequestOptions): Promise<TimePlanDefinitionMathProof>;
    /** Requeue failed time-plan derived events. */
    replayOutbox(companySlug?: string, body?: TimePlanOutboxReplayRequest, options?: RequestOptions): Promise<TimePlanOutboxReplay>;
    /** Read redacted time-plan operator status. */
    getOperationalStatus(companySlug?: string, options?: RequestOptions): Promise<TimePlanOperationalStatus>;
    /** Get an immutable published time-plan version. */
    getPublishedVersion(companySlug: string, planUuid: string, versionUuid: string, options?: RequestOptions): Promise<TimePlanPublishedVersion>;
    /** Validate and preview a time plan. */
    preview(companySlug: string, body: TimePlanDefinition, options?: RequestOptions): Promise<TimePlanAllocationPreview>;
    /** Create a frozen time-plan run. */
    createRun(companySlug: string, body: TimePlanRunRequest, options?: RequestOptions): Promise<TimePlanCreatedRun>;
    /** Get an authoritative time-plan run. */
    getRun(companySlug: string, runUuid: string, options?: RequestOptions): Promise<TimePlanRun>;
    /** Add a bounded time-plan annotation. */
    createAnnotation(companySlug: string, runUuid: string, body: TimePlanAnnotationInput, options?: RequestOptions): Promise<TimePlanAnnotation>;
    /**
     * List bounded time-plan annotations.
     * @param limit 1 to 200.
     */
    listAnnotations(companySlug: string, runUuid: string, limit?: number, options?: RequestOptions): Promise<TimePlanAnnotationListResponse>;
    /** Append a corrected time-plan annotation. */
    correctAnnotation(companySlug: string, runUuid: string, annotationUuid: string, body: TimePlanAnnotationInput, options?: RequestOptions): Promise<TimePlanAnnotation>;
    /** Redact sensitive annotation content. */
    redactAnnotation(companySlug: string, runUuid: string, annotationUuid: string, body: TimePlanRedactionRequest, options?: RequestOptions): Promise<void>;
    /** Execute a version-checked time-plan command. */
    execute(companySlug: string, runUuid: string, body: TimePlanCommandRequest, options?: RequestOptions): Promise<TimePlanCommandResult>;
    /** List persisted system duration observations for a run. */
    listDurationObservations(companySlug: string, runUuid: string, options?: RequestOptions): Promise<TimePlanDurationObservationList>;
    /**
     * List bounded time-plan transition history.
     * @param limit 1 to 200.
     */
    history(companySlug: string, runUuid: string, limit?: number, options?: RequestOptions): Promise<TimePlanHistoryResponse>;
    /**
     * List immutable time-plan prediction snapshots.
     * @param limit 1 to 200.
     */
    listRunPredictions(companySlug: string, runUuid: string, limit?: number, options?: RequestOptions): Promise<TimePlanPredictionSnapshotList>;
    /** Remove one generated-proof run's rebuildable projection. */
    deleteRunProjection(companySlug: string, runUuid: string, options?: RequestOptions): Promise<TimePlanProjectionLoss>;
    /** Rebuild a time-plan run projection from immutable history. */
    repairRun(runUuid: string, options?: CompanyRequestOptions): Promise<TimePlanRunRepair>;
    /** Get a completed time-plan run report. */
    getCompletedDurationReport(companySlug: string, runUuid: string, options?: RequestOptions): Promise<TimePlanCompletedDurationReport>;
    /** Get a time plan. */
    get(companySlug: string, planUuid: string, options?: RequestOptions): Promise<TimePlan>;
    /** Revise a time-plan draft. */
    revise(companySlug: string, planUuid: string, body: TimePlanDraftRevisionRequest, options?: RequestOptions): Promise<TimePlan>;
    /** Publish an immutable time-plan version. */
    publish(companySlug: string, planUuid: string, body: TimePlanRevisionRequest, options?: RequestOptions): Promise<TimePlanVersion>;
    /** Retire a time plan. */
    retire(companySlug: string, planUuid: string, options?: RequestOptions): Promise<TimePlan>;
}
