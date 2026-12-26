import { type ApiRequester, type RequestOptions } from "./request.js";
import type { WorkflowTimingEvaluationArtifact } from "./shared-types.js";
/** Attempt projection. */
export type WorkflowTimingAttempt = {
    stepKey: string;
    attempt: number;
    state: WorkflowTimingAttemptState;
    occurredAt: string;
    receiptAt: string;
    errorClass?: string;
    finishedAt?: string;
    startedAt?: string;
};
/** Attempt projection state. */
export type WorkflowTimingAttemptState = "running" | "completed" | "failed" | "cancelled" | "skipped";
/** Contribution entry. */
export type WorkflowTimingContribution = {
    stepKey: string;
    attempts: number;
    totalMs: number;
    baselineMs: number;
    contributionPermille: number;
};
/** Dimension definition. */
export type WorkflowTimingDimensionDefinition = {
    dimensionKey: string;
    maxValueBytes: number;
};
/** Duration history entry. */
export type WorkflowTimingDurationHistoryEntry = {
    runUuid: string;
    stepKey: string;
    valueMs: number;
    baselineMs: number;
    revisionUuid: string;
    revisionNumber: number;
    outcome: string;
    corrected: boolean;
    observedAt: string;
};
/** Duration history response. */
export type WorkflowTimingDurationHistory = {
    workflowKey: string;
    workflowUuid: string;
    entries: WorkflowTimingDurationHistoryEntry[];
    outcomes: WorkflowTimingOutcomeCounts;
    contributions: WorkflowTimingContribution[];
    latestCompletedRun?: WorkflowTimingRunTiming;
};
/** Evaluation response. */
export type WorkflowTimingEvaluation = {
    workflowKey: string;
    workflowUuid: string;
    seriesKey: string;
    state: WorkflowTimingEvaluationState;
    nextAction: string;
    baselineMs: number;
    outcomes: WorkflowTimingOutcomeCounts;
    artifact?: WorkflowTimingEvaluationArtifact;
    predictionVersionUuid?: string;
};
/** Evaluation response state. */
export type WorkflowTimingEvaluationState = "ready" | "cold_start" | "sparse" | "stale" | "partial" | "unavailable" | "error";
/** Excluded step outcome. */
export type WorkflowTimingExcludedStep = {
    stepKey: string;
    attempt: number;
    outcome: WorkflowTimingExcludedStepOutcome;
};
/** Excluded step outcome outcome. */
export type WorkflowTimingExcludedStepOutcome = "completed" | "failed" | "cancelled" | "skipped" | "open";
/** Expectation. */
export type WorkflowTimingExpectation = {
    seriesKey: string;
    state: WorkflowTimingState;
    baselineMs: number;
    sampleCount: number;
    method: string;
    methodVersion: string;
    inputHash: string;
    generatedAt: string;
    evidenceWindowStart: string;
    warnings: string[];
    attempt?: number;
    conservativeHighMs?: number;
    conservativeLowMs?: number;
    expectedMs?: number;
    predictionVersionUuid?: string;
    stepKey?: string;
};
/** Expectation state. */
export declare const WORKFLOW_TIMING_STATES: {
    readonly ready: "ready";
    readonly coldStart: "cold_start";
    readonly sparse: "sparse";
    readonly stale: "stale";
    readonly partial: "partial";
    readonly unavailable: "unavailable";
    readonly error: "error";
};
/** Expectation state. */
export type WorkflowTimingState = (typeof WORKFLOW_TIMING_STATES)[keyof typeof WORKFLOW_TIMING_STATES];
/** Fact payload. */
export type WorkflowTimingFact = {
    kind: WorkflowTimingFactKind;
    occurredAt: string;
    dimensions?: Record<string, string>;
    run?: WorkflowTimingRunFact;
    step?: WorkflowTimingStepFact;
};
/** Fact payload kind. */
export declare const WORKFLOW_TIMING_FACT_KINDS: {
    readonly runStarted: "run_started";
    readonly runFinished: "run_finished";
    readonly stepStarted: "step_started";
    readonly stepFinished: "step_finished";
};
/** Fact payload kind. */
export type WorkflowTimingFactKind = (typeof WORKFLOW_TIMING_FACT_KINDS)[keyof typeof WORKFLOW_TIMING_FACT_KINDS];
/** Fact provenance. */
export type WorkflowTimingProvenance = {
    actorKind: string;
    actorRef: string;
    collector?: string;
};
/** Outcome counts. */
export type WorkflowTimingOutcomeCounts = {
    completedRuns: number;
    failedRuns: number;
    cancelledRuns: number;
    runningRuns: number;
    completedSteps: number;
    failedAttempts: number;
    skippedAttempts: number;
    cancelledSteps: number;
    openAttempts: number;
    retries: number;
};
/** Rebuild result. */
export type WorkflowTimingRebuildResult = {
    runUuid: string;
    workflowKey: string;
    externalRunId: string;
    facts: number;
    status: WorkflowTimingProjectionStatus;
    projection: WorkflowTimingRunProjection;
    durations: WorkflowTimingDurationProjection;
    observationsWritten: number;
};
/** Run duration fact. */
export type WorkflowTimingRunDuration = {
    valueMs: number;
    baselineMs: number;
    startedAt: string;
    finishedAt: string;
};
/** Run fact. */
export type WorkflowTimingRunFact = {
    state: WorkflowTimingRunFactState;
};
/** Run fact state. */
export type WorkflowTimingRunFactState = "running" | "completed" | "failed" | "cancelled";
/** Run list response. */
export type WorkflowTimingRunList = {
    items: WorkflowTimingRunSummary[];
};
/** Run prediction. */
export type WorkflowTimingPrediction = {
    runUuid: string;
    workflowKey: string;
    externalRunId: string;
    state: WorkflowTimingRunPredictionState;
    allowOverlap: boolean;
    run: WorkflowTimingExpectation;
    steps: WorkflowTimingExpectation[];
    generatedAt: string;
};
/** Run prediction state. */
export type WorkflowTimingRunPredictionState = "running" | "completed" | "failed" | "cancelled";
/** Run projection. */
export type WorkflowTimingRunProjection = {
    runUuid: string;
    state: WorkflowTimingRunProjectionState;
    corrected: boolean;
    receiptAt: string;
    dimensions: Record<string, string>;
    attempts: WorkflowTimingAttempt[];
    appliedLedgerId: number;
    openAttempts: number;
    finishedAt?: string;
    occurredAt?: string;
    startedAt?: string;
};
/** Run projection state. */
export type WorkflowTimingRunProjectionState = "running" | "completed" | "failed" | "cancelled";
/** Run projection status. */
export type WorkflowTimingProjectionStatus = {
    state: string;
    projectedLedgerId: number;
    latestLedgerId: number;
    pendingFacts: number;
    healthy: boolean;
    nextAction: string;
    foldError?: string;
};
/** Run read response. */
export type WorkflowTimingRun = {
    runUuid: string;
    workflowKey: string;
    workflowUuid: string;
    revisionUuid: string;
    revisionNumber: number;
    revisionHash: string;
    externalRunId: string;
    state: WorkflowTimingRunState;
    receiptAt: string;
    dimensions: Record<string, string>;
    attempts: WorkflowTimingAttempt[];
    projectionStatus: WorkflowTimingProjectionStatus;
    finishedAt?: string;
    sourceOccurredAt?: string;
    startedAt?: string;
};
/** Run read response state. */
export type WorkflowTimingRunState = "running" | "completed" | "failed" | "cancelled";
/** Run summary. */
export type WorkflowTimingRunSummary = {
    runUuid: string;
    externalRunId: string;
    workflowKey: string;
    state: WorkflowTimingRunSummaryState;
    pendingFacts: number;
    openAttempts: number;
    receiptAt: string;
    finishedAt?: string;
    startedAt?: string;
};
/** Run summary state. */
export type WorkflowTimingRunSummaryState = "running" | "completed" | "failed" | "cancelled";
/** Run timing summary. */
export type WorkflowTimingRunTiming = {
    runUuid: string;
    wallClockMs: number;
    activeMs: number;
    waitMs: number;
    nominalMs: number;
};
/** Step declaration. */
export type WorkflowTimingStepDeclaration = {
    stepKey: string;
    name: string;
    nominalMs: number;
};
/** Step definition. */
export type WorkflowTimingStepDefinition = {
    stepKey: string;
    name: string;
    sequence: number;
    nominalMs: number;
};
/** Step duration fact. */
export type WorkflowTimingStepDuration = {
    stepKey: string;
    attempt: number;
    valueMs: number;
    baselineMs: number;
    startedAt: string;
    finishedAt: string;
    receiptAt: string;
};
/** Step fact. */
export type WorkflowTimingStepFact = {
    stepKey: string;
    attempt: number;
    state: WorkflowTimingStepFactState;
    errorClass?: string;
};
/** Step fact state. */
export type WorkflowTimingStepFactState = "running" | "completed" | "failed" | "cancelled" | "skipped";
/** Timing duration projection. */
export type WorkflowTimingDurationProjection = {
    runEligible: boolean;
    run: WorkflowTimingRunDuration;
    steps: WorkflowTimingStepDuration[];
    excluded: WorkflowTimingExcludedStep[];
    activeMs: number;
    waitMs: number;
    openAttempts: number;
};
/** Timing observation. */
export type WorkflowTimingObservation = {
    workflowKey: string;
    externalRunId: string;
    idempotencyKey: string;
    fact: WorkflowTimingFact;
    provenance?: WorkflowTimingProvenance;
    supersedesFactUuid?: string;
};
/** Timing observation batch result. */
export type WorkflowTimingBatchResult = {
    results: WorkflowTimingObservationResult[];
    accepted: number;
    rejected: number;
    duplicates: number;
};
/** Timing observation result. */
export type WorkflowTimingObservationResult = {
    index: number;
    accepted: boolean;
    duplicate: boolean;
    workflowKey: string;
    externalRunId: string;
    idempotencyKey: string;
    errorCode?: string;
    errorMessage?: string;
    factUuid?: string;
    runUuid?: string;
};
/** Workflow declaration. */
export type WorkflowTimingDeclaration = {
    workflowKey: string;
    name: string;
    steps: WorkflowTimingStepDeclaration[];
    allowOverlap?: boolean;
    description?: string;
    dimensions?: string[];
    predictionVersionUuid?: string;
    retired?: boolean;
};
/** Workflow definition. */
export type WorkflowTimingDefinition = {
    uuid: string;
    workflowKey: string;
    name: string;
    description: string;
    status: WorkflowTimingDefinitionStatus;
    currentRevision: WorkflowTimingRevision;
    revisionCount: number;
};
/** Workflow definition list. */
export type WorkflowTimingDefinitionList = {
    items: WorkflowTimingDefinition[];
};
/** Workflow definition reconcile result. */
export type WorkflowTimingReconcileResult = {
    definition: WorkflowTimingDefinition;
    created: boolean;
    revisionChanged: boolean;
};
/** Workflow definition status. */
export type WorkflowTimingDefinitionStatus = "active" | "retired";
/** Workflow revision. */
export type WorkflowTimingRevision = {
    uuid: string;
    number: number;
    hash: string;
    allowOverlap: boolean;
    dimensions: WorkflowTimingDimensionDefinition[];
    steps: WorkflowTimingStepDefinition[];
    predictionVersionUuid?: string;
};
/** What `listRuns` asks for. */
export type WorkflowTimingRunListQuery = {
    workflowKey?: string;
    /** 1 to 200. Default 50. */
    limit?: number;
};
/** Workflow timings. */
export declare class WorkflowTimingAdminClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** Append a superseding fact for an accepted observation. */
    correctObservation(companySlug: string, observation: WorkflowTimingObservation, options?: RequestOptions): Promise<WorkflowTimingBatchResult>;
    /**
     * List tenant-scoped workflow timing definitions.
     * @param limit 1 to 200. Default 50.
     */
    listDefinitions(companySlug?: string, limit?: number, options?: RequestOptions): Promise<WorkflowTimingDefinitionList>;
    /** Get one tenant-scoped workflow timing definition. */
    getDefinition(companySlug: string, workflowKey: string, options?: RequestOptions): Promise<WorkflowTimingDefinition>;
    /** Declaratively reconcile one workflow shape (idempotent; a change creates a forward-only revision). */
    reconcileDefinition(companySlug: string, body: WorkflowTimingDeclaration, options?: RequestOptions): Promise<WorkflowTimingReconcileResult>;
    /**
     * Read completed duration history with outcomes, revision and step contribution.
     * @param limit 1 to 200. Default 50.
     */
    getDurationHistory(companySlug: string, workflowKey: string, limit?: number, options?: RequestOptions): Promise<WorkflowTimingDurationHistory>;
    /** Evaluate one workflow series with the chronological rolling-origin fold. */
    getEvaluation(companySlug: string, workflowKey: string, seriesKey?: string, options?: RequestOptions): Promise<WorkflowTimingEvaluation>;
    /** Append one observed run/step fact with an idempotency key. */
    appendObservation(companySlug: string, observation: WorkflowTimingObservation, options?: RequestOptions): Promise<WorkflowTimingBatchResult>;
    /** Append a bounded batch of observed facts; each item returns its own result. */
    appendObservations(companySlug: string, observations: WorkflowTimingObservation[], options?: RequestOptions): Promise<WorkflowTimingBatchResult>;
    /** List observed workflow runs with their projection status. */
    listRuns(companySlug?: string, query?: WorkflowTimingRunListQuery, options?: RequestOptions): Promise<WorkflowTimingRunList>;
    /** Get one observed workflow run and its projection status. */
    getRun(companySlug: string, runUuid: string, options?: RequestOptions): Promise<WorkflowTimingRun>;
    /** Read the evidence-backed completion expectation for one observed run and its steps. */
    getPrediction(companySlug: string, runUuid: string, options?: RequestOptions): Promise<WorkflowTimingPrediction>;
    /** Deterministically rebuild one run's projections and duration facts. */
    rebuildRun(companySlug: string, runUuid: string, options?: RequestOptions): Promise<WorkflowTimingRebuildResult>;
}
