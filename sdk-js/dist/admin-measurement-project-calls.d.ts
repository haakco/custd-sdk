import { type ApiRequester, type CompanyRequestOptions, type RequestOptions } from "./request.js";
import type { AppForecastMethod } from "./shared-types.js";
/** Measurement calibration exercise create request. */
export type MeasurementCalibrationExerciseCreate = {
    question: string;
    confidence: number;
    actualValue?: number;
    contained?: boolean;
    /** Omitted means 0. */
    lowerBound?: number;
    /** Your own facts about the exercise; any JSON. */
    metadata?: Record<string, unknown>;
    priorUuid?: string;
    resolvedAt?: string;
    /** Omitted means 0. */
    upperBound?: number;
};
/** Measurement calibration exercise response. */
export type MeasurementCalibrationExercise = {
    exerciseUuid: string;
    projectCode: string;
    status: string;
    createdAt: string;
    updatedAt: string;
    question: string;
    confidence: number;
    lowerBound: number;
    upperBound: number;
    actualValue?: number;
    contained?: boolean;
    resolvedAt?: string;
};
/** Measurement decision choice request. */
export type MeasurementDecisionChoiceCreate = {
    choiceCode: string;
    name: string;
    expression: MeasurementDecisionExpression;
    description?: string;
};
/** Measurement decision choice response. */
export type MeasurementDecisionChoice = {
    choiceUuid: string;
    choiceCode: string;
    name: string;
    description: string;
    expression?: MeasurementDecisionExpression;
};
/** Measurement decision distribution parameters. */
export type MeasurementDecisionDistributionParameters = {
    max?: number;
    mean?: number;
    min?: number;
    mode?: number;
    "std-dev"?: number;
    value?: number;
};
/** Measurement decision expression. */
export type MeasurementDecisionExpression = {
    kind: string;
    children?: MeasurementDecisionExpression[];
    value?: number;
    variableCode?: string;
};
/** Measurement decision model create request. */
export type MeasurementDecisionModelCreate = {
    decisionCode: string;
    name: string;
    status: string;
    choices: MeasurementDecisionChoiceCreate[];
    variables: MeasurementDecisionVariableCreate[];
    description?: string;
    objective?: string;
};
/** Measurement decision model list response. */
export type MeasurementDecisionModelList = {
    decisions: MeasurementDecisionModel[];
};
/** Measurement decision model response. */
export type MeasurementDecisionModel = {
    decisionUuid: string;
    decisionCode: string;
    projectCode: string;
    status: string;
    name: string;
    description: string;
    objective: string;
    createdAt: string;
    updatedAt: string;
    choices?: MeasurementDecisionChoice[];
    variables?: MeasurementDecisionVariable[];
};
/** Measurement decision model update request. */
export type MeasurementDecisionModelUpdate = {
    description?: string;
    name?: string;
    objective?: string;
    status?: string;
};
/** Measurement decision variable request. */
export type MeasurementDecisionVariableCreate = {
    variableCode: string;
    name: string;
    distributionSlug: string;
    parameters: MeasurementDecisionDistributionParameters;
    measurementCost?: number;
    unitSlug?: string;
};
/** Measurement decision variable response. */
export type MeasurementDecisionVariable = {
    variableUuid: string;
    variableCode: string;
    name: string;
    unitSlug: string;
    distributionSlug: string;
    measurementCost: number;
    parameters?: MeasurementDecisionDistributionParameters;
};
/** Measurement import run response. */
export type MeasurementImportRun = {
    importId: string;
    projectCode: string;
    source: string;
    rowCount: number;
    accepted: number;
    rejected: number;
    createdAt: string;
    results: MeasurementObservationResult[];
    completedAt?: string;
};
/** Measurement observation bulk request. */
export type MeasurementObservationBulkRequest = {
    rows?: MeasurementObservationInput[];
};
/** Measurement observation bulk response. */
export type MeasurementObservationBulkResponse = {
    importId: string;
    accepted: number;
    rejected: number;
    results: MeasurementObservationResult[];
    completedTargetUuid?: string;
};
/** Measurement observation result. */
export type MeasurementObservationResult = {
    rowIndex: number;
    success: boolean;
    detail?: string;
    observationUuid?: string;
    status?: number;
    title?: string;
    type?: string;
};
/** Measurement observation row. */
export type MeasurementObservationInput = {
    seriesUuid: string;
    observedAt: string;
    value: number;
    idempotencyKey?: string;
    observationUuid?: string;
};
/** Measurement project. */
export type MeasurementProject = {
    projectUuid: string;
    projectCode: string;
    kind: string;
    status: string;
    name: string;
    description: string;
    createdAt: string;
    updatedAt: string;
    delivery: MeasurementProjectDelivery;
    run: MeasurementProjectRun;
    series?: MeasurementSeries[];
    target?: MeasurementTarget;
};
/** Measurement project create request. */
export type MeasurementProjectCreate = {
    projectCode: string;
    kind: MeasurementProjectCreateKind;
    name: string;
    series: MeasurementSeriesCreate[];
    target: MeasurementTargetCreate;
    companySlug?: string;
    description?: string;
};
/** Measurement project create request kind. */
export type MeasurementProjectCreateKind = "deadline_forecast" | "runway_forecast" | "decision_analysis" | "calibration" | "duration" | "event_probability";
/** Measurement project delivery. */
export type MeasurementProjectDelivery = {
    definitionOfDone: string;
    completedAt?: string;
    targetDate?: string;
};
/** Measurement project list response. */
export type MeasurementProjectListResponse = {
    projects: MeasurementProject[];
};
/** Measurement project run. */
export type MeasurementProjectRun = {
    similar: boolean;
    forecastMethod?: string;
    seriesRootUuid?: string;
};
/** Measurement series create request. */
export type MeasurementSeriesCreate = {
    seriesCode: string;
    name: string;
    unitSlug: string;
    completionDirection: string;
    source: string;
    /** At most 100 characters. */
    unitLabel?: string;
};
/** Measurement series response. */
export type MeasurementSeries = {
    seriesUuid: string;
    seriesCode: string;
    name: string;
    unitSlug: string;
    completionDirection: string;
    source: string;
    unitLabel?: string;
};
/** Measurement target create request. */
export type MeasurementTargetCreate = {
    targetCode: string;
    name: string;
    state: string;
    targetDate?: string;
    /** Omitted means 0. */
    targetValue?: number;
};
/** Measurement target response. */
export type MeasurementTarget = {
    targetUuid: string;
    targetCode: string;
    name: string;
    targetValue: number;
    state: string;
    completedAt?: string;
    targetDate?: string;
};
/** Project complete request. */
export type MeasurementProjectComplete = {
    completedAt: string;
};
/** Project estimate. */
export type AppProjectEstimate = {
    estimateUuid: string;
    estimatedAt: string;
    lowDate: string;
    highDate: string;
    note: string;
};
/** Project estimate create request. */
export type AppEstimateCreateRequest = {
    lowDate: string;
    highDate: string;
    estimatedAt?: string;
    /** At most 2000 characters. */
    note?: string;
};
/** Project estimate list response. */
export type AppProjectEstimateList = {
    estimates: AppProjectEstimate[];
    deliveryTargetDate?: string;
    latest?: AppProjectEstimateStatus;
};
/** Project estimate status. */
export type AppProjectEstimateStatus = {
    estimate: AppProjectEstimate;
    ageDays: number;
    chanceByDeliveryTarget?: number;
    movementDays?: number;
};
/** Project run create request. */
export type AppRunCreateRequest = {
    projectCode: string;
    /** Defaults to the source project's name. */
    name?: string;
    /** Deadline for the new run's target. */
    targetDate?: string;
};
/** Project update request. */
export type MeasurementProjectUpdate = {
    /** At most 10000 characters. */
    definitionOfDone?: string;
    deliveryTargetDate?: string;
    description?: string;
    forecastMethod?: AppForecastMethod;
    name?: string;
    runSimilar?: boolean;
    status?: string;
};
/** Measurement projects, their estimates, decisions and observations. */
export declare class AdminMeasurementProjectCalls {
    protected readonly request: ApiRequester;
    constructor(request: ApiRequester);
    /** Create a measurement project. */
    create(body: MeasurementProjectCreate, companySlug?: string, options?: RequestOptions): Promise<MeasurementProject>;
    /** List measurement projects. */
    list(companySlug?: string, options?: RequestOptions): Promise<MeasurementProjectListResponse>;
    /**
     * Get a measurement project.
     * @param projectUuid Measurement project UUID or code.
     */
    get(projectUuid: string, companySlug?: string, options?: RequestOptions): Promise<MeasurementProject>;
    /**
     * Update a measurement project.
     * @param projectUuid Measurement project UUID or code.
     */
    update(projectUuid: string, body: MeasurementProjectUpdate, companySlug?: string, options?: RequestOptions): Promise<MeasurementProject>;
    /**
     * Create a measurement calibration exercise.
     * @param projectUuid Measurement project UUID or code.
     */
    createCalibrationExercise(projectUuid: string, body: MeasurementCalibrationExerciseCreate, companySlug?: string, options?: RequestOptions): Promise<MeasurementCalibrationExercise>;
    /**
     * Cancel a measurement project.
     * @param projectUuid Measurement project UUID or code.
     */
    cancel(projectUuid: string, companySlug?: string, options?: RequestOptions): Promise<MeasurementProject>;
    /**
     * Complete a measurement project with its actual date.
     * @param projectUuid Measurement project UUID.
     */
    complete(projectUuid: string, body: MeasurementProjectComplete, companySlug?: string, options?: RequestOptions): Promise<MeasurementProject>;
    /**
     * Create a measurement decision model.
     * @param projectUuid Measurement project UUID or code.
     */
    createDecisionModel(projectUuid: string, body: MeasurementDecisionModelCreate, companySlug?: string, options?: RequestOptions): Promise<MeasurementDecisionModel>;
    /**
     * List measurement decision models.
     * @param projectUuid Measurement project UUID or code.
     */
    listDecisions(projectUuid: string, companySlug?: string, options?: RequestOptions): Promise<MeasurementDecisionModelList>;
    /**
     * Get a measurement decision model.
     * @param projectUuid Measurement project UUID or code.
     * @param decisionUuid Measurement decision UUID.
     */
    getDecision(projectUuid: string, decisionUuid: string, companySlug?: string, options?: RequestOptions): Promise<MeasurementDecisionModel>;
    /**
     * Update a measurement decision model.
     * @param projectUuid Measurement project UUID or code.
     * @param decisionUuid Measurement decision UUID.
     */
    updateDecision(projectUuid: string, decisionUuid: string, body: MeasurementDecisionModelUpdate, companySlug?: string, options?: RequestOptions): Promise<MeasurementDecisionModel>;
    /**
     * Archive a measurement decision model.
     * @param projectUuid Measurement project UUID or code.
     * @param decisionUuid Measurement decision UUID.
     */
    deleteDecision(projectUuid: string, decisionUuid: string, companySlug?: string, options?: RequestOptions): Promise<void>;
    /**
     * Record a delivery estimate.
     * @param projectUuid Measurement project UUID.
     */
    addEstimate(projectUuid: string, body: AppEstimateCreateRequest, companySlug?: string, options?: RequestOptions): Promise<AppProjectEstimate>;
    /**
     * List a measurement project's delivery estimates.
     * @param projectUuid Measurement project UUID or code.
     */
    listEstimates(projectUuid: string, companySlug?: string, options?: RequestOptions): Promise<AppProjectEstimateList>;
    /**
     * Get a measurement import.
     * @param projectUuid Measurement project UUID or code.
     * @param importUuid Measurement import UUID.
     */
    getImportRun(projectUuid: string, importUuid: string, companySlug?: string, options?: RequestOptions): Promise<MeasurementImportRun>;
    /**
     * Import measurement observations.
     * @param projectUuid Measurement project UUID or code.
     */
    submitObservations(projectUuid: string, body: MeasurementObservationBulkRequest, options?: CompanyRequestOptions): Promise<MeasurementObservationBulkResponse>;
    /**
     * Import CSV measurement observations.
     * @param projectUuid Measurement project UUID or code.
     */
    importCSVString(projectUuid: string, csv: string, expectedRows: number, options?: CompanyRequestOptions): Promise<MeasurementObservationBulkResponse>;
    /**
     * Start a new run of a measurement project.
     * @param projectUuid Measurement project UUID to start the new run from.
     */
    addRun(projectUuid: string, body: AppRunCreateRequest, companySlug?: string, options?: RequestOptions): Promise<MeasurementProject>;
    /**
     * Create measurement series.
     * @param projectUuid Measurement project UUID or code.
     */
    addSeries(projectUuid: string, body: MeasurementSeriesCreate, companySlug?: string, options?: RequestOptions): Promise<MeasurementSeries>;
    /**
     * Create a measurement target.
     * @param projectUuid Measurement project UUID or code.
     */
    addTarget(projectUuid: string, body: MeasurementTargetCreate, companySlug?: string, options?: RequestOptions): Promise<MeasurementTarget>;
    /**
     * Reopen a met measurement target.
     * @param projectUuid Measurement project UUID.
     * @param targetUuid Measurement target UUID.
     */
    reopenTarget(projectUuid: string, targetUuid: string, companySlug?: string, options?: RequestOptions): Promise<MeasurementTarget>;
}
