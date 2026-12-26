import { type ApiRequester, type RequestOptions } from "./request.js";
import type { AppForecastMethod } from "./shared-types.js";
/** Compiled presentation. */
export type AppForecastStoryPresentation = {
    presetId: string;
    version: number;
    renderer: string;
    width: number;
    height: number;
    nonColorEncoding: string;
    layers: PresentationLayer[];
    references: PresentationReference[];
    summary: string;
    caption: string;
    tableColumns: PresentationTableColumn[];
    tableRows: PresentationTableRow[];
    supportingTables?: PresentationSupportingTable[];
};
/** Measurement forecast counter result. */
export type AppForecastCounterResult = {
    pooledRunCount: number;
    detail: MeasurementForecastDetail;
    completionInterval?: AppForecastInterval;
    deadlineProbability?: number;
    rate?: MeasurementForecastRate;
};
/** Measurement forecast detail. */
export type MeasurementForecastDetail = {
    posteriorLines: MeasurementForecastLine[];
    arrivalHistogram: MeasurementForecastHistogram;
};
/** Measurement forecast histogram. */
export type MeasurementForecastHistogram = {
    bins: MeasurementForecastHistogramBin[];
    neverCount: number;
};
/** Measurement forecast histogram bin. */
export type MeasurementForecastHistogramBin = {
    start: string;
    end: string;
    count: number;
};
/** Measurement forecast interval. */
export type AppForecastInterval = {
    confidence: number;
    lower: string;
    upper: string;
};
/** Measurement forecast line. */
export type MeasurementForecastLine = {
    points: AppForecastPoint[];
};
/** Measurement forecast point. */
export type AppForecastPoint = {
    at: string;
    value: number;
};
/** Measurement forecast rate. */
export type MeasurementForecastRate = {
    perSecond: number;
    perMinute: number;
    perHour: number;
    perDay: number;
};
/** Measurement forecast run request. */
export type AppForecastRunRequest = {
    forecastFrom?: string;
    method?: AppForecastMethod;
    /** At most 20000. */
    sampleCount?: number;
    seed?: number;
};
/** Measurement forecast run response. */
export type AppForecastRun = {
    forecastRunUuid: string;
    projectUuid: string;
    status: string;
    method: string;
    generatedAt: string;
    inputCount: number;
    sampleCount: number;
    seed: number;
    percentiles: Record<string, string>;
    provenance: Record<string, string>;
    counter?: AppForecastCounterResult;
    forecastFrom?: string;
    warnings?: AppForecastWarning[];
};
/** Measurement forecast story delivery. */
export type MeasurementForecastStoryDelivery = {
    estimates: AppForecastStoryEstimate[];
    targetDate?: string;
};
/** Measurement forecast story estimate. */
export type AppForecastStoryEstimate = {
    estimatedAt: string;
    low: string;
    high: string;
    widthDays: number;
    movementDays?: number;
    note?: string;
};
/** Measurement forecast story observation. */
export type MeasurementForecastStoryObservation = {
    observedAt: string;
    value: number;
};
/** Measurement forecast story percentiles. */
export type MeasurementForecastStoryPercentiles = {
    p10?: string;
    p25?: string;
    p50?: string;
    p75?: string;
    p90?: string;
};
/** Measurement forecast story provenance. */
export type MeasurementForecastStoryProvenance = {
    owner: string;
    generatedAt: string;
    latestEngine?: string;
    latestInputHash?: string;
};
/** Measurement forecast story response. */
export type AppForecastStory = {
    projectUuid: string;
    projectName: string;
    projectKind: string;
    state: string;
    truncated: boolean;
    target: MeasurementForecastStoryTarget;
    observations: MeasurementForecastStoryObservation[];
    snapshots: AppForecastStorySnapshot[];
    delivery: MeasurementForecastStoryDelivery;
    presentation: AppForecastStoryPresentation;
    trust: MeasurementForecastStoryTrust;
    provenance: MeasurementForecastStoryProvenance;
    currentSnapshotUuid?: string;
    prediction?: AppForecastStoryPrediction;
};
/** Measurement forecast story snapshot. */
export type AppForecastStorySnapshot = {
    runUuid: string;
    asOfAt: string;
    generatedAt: string;
    status: string;
    method: string;
    inputCount: number;
    sampleCount: number;
    percentiles: MeasurementForecastStoryPercentiles;
    intervalState: string;
    movement: string;
    horizonEndAt?: string;
    inputHash?: string;
    observedValue?: number;
    outputProbability?: number;
    warnings?: AppForecastWarning[];
};
/** Measurement forecast story target. */
export type MeasurementForecastStoryTarget = {
    available: boolean;
    label: string;
    value: number;
    deadline?: string;
};
/** Measurement forecast story trust. */
export type MeasurementForecastStoryTrust = {
    state: string;
    observationCount: number;
    snapshotCount: number;
    evidence: string;
};
/** Measurement forecast warning. */
export type AppForecastWarning = {
    code: string;
    severity: string;
    message: string;
};
/** Measurement prediction calibration bucket. */
export type MeasurementPredictionCalibrationBucket = {
    lower: number;
    upper: number;
    predicted: number;
    sampleCount: number;
    positiveCount: number;
    observedRate?: number;
};
/** Measurement prediction contribution. */
export type MeasurementPredictionContribution = {
    featureKey: string;
    value: number;
    delta: number;
    movement: string;
    featureValue?: number;
};
/** Measurement prediction source health. */
export type MeasurementPredictionSourceHealth = {
    sourceKey: string;
    displayName: string;
    status: string;
    consecutiveFailures: number;
    lastAttemptAt?: string;
    lastSucceededAt?: string;
    nextEligibleAt?: string;
};
/** Measurement prediction story. */
export type AppForecastStoryPrediction = {
    history: MeasurementPredictionStoryPoint[];
    contributions: MeasurementPredictionContribution[];
    sources: MeasurementPredictionSourceHealth[];
    outcomes: MeasurementPredictionStoryOutcome[];
    definitionUuid: string;
    definitionKey: string;
    displayName: string;
    state: string;
    qualityState: string;
    current?: MeasurementPredictionStoryPoint;
    evaluation?: MeasurementPredictionStoryEvaluation;
};
/** Measurement prediction story evaluation. */
export type MeasurementPredictionStoryEvaluation = {
    windowStartAt: string;
    windowEndAt: string;
    resolvedRunCount: number;
    positiveCount: number;
    negativeCount: number;
    calibration: MeasurementPredictionCalibrationBucket[];
    brierScore?: number;
    logLoss?: number;
};
/** Measurement prediction story outcome. */
export type MeasurementPredictionStoryOutcome = {
    runUuid: string;
    resolution: string;
    observedValue: number;
    isLateEvidence: boolean;
    outcomeKind?: string;
    resolvedAt?: string;
};
/** Measurement prediction story point. */
export type MeasurementPredictionStoryPoint = {
    runUuid: string;
    asOfAt: string;
    probability: number;
    horizonEndAt?: string;
    inputHash?: string;
};
/** Measurement simulation run request. */
export type MeasurementSimulationRunRequest = {
    sampleCount?: number;
    seed?: number;
};
/** Measurement simulation run response. */
export type MeasurementSimulationRun = {
    simulationRunUuid: string;
    projectUuid: string;
    decisionUuid: string;
    status: string;
    method: string;
    generatedAt: string;
    completedAt: string;
    sampleCount: number;
    seed: number;
    variables: MeasurementSimulationVariable[];
    provenance: Record<string, string>;
    warnings?: AppForecastWarning[];
};
/** Measurement voi variable response. */
export type MeasurementSimulationVariable = {
    variableUuid: string;
    name: string;
    rank: number;
    evpi: number;
    measurementCost: number;
    worthMeasuring: boolean;
    evppi?: number;
};
/** Presentation layer. */
export type PresentationLayer = {
    role: PresentationLayerRole;
    label: string;
    yKind: PresentationLayerYKind;
    points: PresentationPoint[];
};
/** Presentation layer role. */
export type PresentationLayerRole = "observed_progress" | "previous_snapshots" | "outer_interval" | "inner_interval" | "median";
/** Presentation layer y kind. */
export type PresentationLayerYKind = "numeric" | "temporal";
/** Presentation point. */
export type PresentationPoint = {
    x: string;
    date?: string;
    lowerDate?: string;
    lowerValue?: number;
    selected?: boolean;
    snapshotUuid?: string;
    upperDate?: string;
    upperValue?: number;
    value?: number;
};
/** Presentation reference. */
export type PresentationReference = {
    role: string;
    label: string;
    date?: string;
    value?: number;
};
/** Presentation supporting table. */
export type PresentationSupportingTable = {
    key: string;
    label: string;
    columns: PresentationTableColumn[];
    rows: PresentationSupportingTableRow[];
};
/** Presentation supporting table row. */
export type PresentationSupportingTableRow = {
    key: string;
    cells: string[];
};
/** Presentation table column. */
export type PresentationTableColumn = {
    key: string;
    label: string;
};
/** Presentation table row. */
export type PresentationTableRow = {
    snapshotUuid: string;
    cells: string[];
};
/** Forecast and simulation runs of a measurement project. */
export declare class MeasurementProjectRuns {
    private readonly request;
    constructor(request: ApiRequester);
    /**
     * Run a decision simulation.
     * @param projectUuid Tenant-scoped measurement project UUID.
     * @param decisionUuid Decision model UUID within the project.
     */
    runDecisionSimulation(projectUuid: string, decisionUuid: string, body?: MeasurementSimulationRunRequest, options?: RequestOptions): Promise<MeasurementSimulationRun>;
    /**
     * Get a decision simulation run.
     * @param projectUuid Tenant-scoped measurement project UUID.
     * @param decisionUuid Decision model UUID within the project.
     * @param runUuid Simulation run UUID.
     */
    getDecisionSimulationRun(projectUuid: string, decisionUuid: string, runUuid: string, options?: RequestOptions): Promise<MeasurementSimulationRun>;
    /**
     * Run a measurement forecast.
     * @param projectUuid Tenant-scoped measurement project UUID.
     */
    runForecast(projectUuid: string, body?: AppForecastRunRequest, options?: RequestOptions): Promise<AppForecastRun>;
    /**
     * Get a measurement forecast run.
     * @param projectUuid Tenant-scoped measurement project UUID.
     * @param runUuid Measurement forecast run UUID.
     */
    getForecastRun(projectUuid: string, runUuid: string, options?: RequestOptions): Promise<AppForecastRun>;
    /**
     * Get recorded forecast story.
     * @param projectUuid Tenant-scoped measurement project UUID.
     */
    getForecastStory(projectUuid: string, options?: RequestOptions): Promise<AppForecastStory>;
}
