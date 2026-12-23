import { type ApiRequester, type RequestOptions } from "./request.js";
import type { AppModelInputSource } from "./shared-types.js";
/** Bound input. */
export type AppModelBoundInput = {
    quantity: string;
    source: AppModelInputSource;
    state: AppModelBoundState;
    detail?: string;
    forecastGeneratedAt?: string;
    forecastRunUuid?: string;
    value?: number;
};
/** Bound input state. */
export declare const APP_MODEL_BOUND_STATES: {
    readonly resolved: "resolved";
    readonly sourceMissing: "source_missing";
    readonly valueMissing: "value_missing";
};
/** Bound input state. */
export type AppModelBoundState = (typeof APP_MODEL_BOUND_STATES)[keyof typeof APP_MODEL_BOUND_STATES];
/** Decision. */
export type AppModelDecision = {
    output: string;
    threshold: number;
    /** More than 0. */
    valuePerUnit: number;
    minimumWorthwhile?: number;
};
/** Histogram. */
export type AppModelHistogram = {
    min: number;
    max: number;
    counts: number[];
};
/** Information. */
export type AppModelInformation = {
    recommended: AppModelInformationRecommended;
    actProbability: number;
    expectedValueOfPerfectInformation: number;
    inputs: AppModelInputInformation[];
    suggestedNextMeasurement?: string;
};
/** Information recommended. */
export type AppModelInformationRecommended = "act" | "hold";
/** Input information. */
export type AppModelInputInformation = {
    name: string;
    expectedValueOfPerfectInformation: number;
};
/** Input sensitivity. */
export type AppModelInputSensitivity = {
    name: string;
    rankCorrelation: number;
    share: number;
    scatter?: AppModelScatterPoint[];
};
/** Percentiles. */
export type AppModelPercentiles = {
    p5: number;
    p25: number;
    p50: number;
    p75: number;
    p95: number;
};
/** Quantity error. */
export type AppModelQuantityError = {
    code: string;
    detail: string;
};
/** Quantity result. */
export type AppModelQuantityResult = {
    name: string;
    error?: AppModelQuantityError;
    summary?: AppModelQuantitySummary;
};
/** Quantity summary. */
export type AppModelQuantitySummary = {
    mean: number;
    stdDev: number;
    percentiles: AppModelPercentiles;
    histogram: AppModelHistogram;
};
/** Run detail. */
export type AppModelRun = {
    boundInputs: AppModelBoundInput[];
    runUuid: string;
    modelUuid: string;
    versionNumber: number;
    trigger: AppModelRunTrigger;
    seed: number;
    sampleCount: number;
    createdAt: string;
    quantities: AppModelQuantityResult[];
    decision?: AppModelDecision;
    information?: AppModelInformation;
    sensitivity?: AppModelSensitivity;
    sensitivityOutput?: string;
    sourceForecastRunUuid?: string;
};
/** Run detail trigger. */
export declare const APP_MODEL_RUN_TRIGGERS: {
    readonly request: "request";
    readonly sourceChanged: "source_changed";
};
/** Run detail trigger. */
export type AppModelRunTrigger = (typeof APP_MODEL_RUN_TRIGGERS)[keyof typeof APP_MODEL_RUN_TRIGGERS];
/** Run list. */
export type UncertaintyModelRunList = {
    runs: UncertaintyModelRunSummary[];
};
/** Run request. */
export type AppModelRunRequest = {
    seed: number;
    decision?: AppModelDecision;
    /** 0 to 10000. */
    sampleCount?: number;
    sensitivityOutput?: string;
    /** At least 0. */
    versionNumber?: number;
};
/** Run summary. */
export type UncertaintyModelRunSummary = {
    runUuid: string;
    modelUuid: string;
    versionNumber: number;
    trigger: AppModelRunTrigger;
    seed: number;
    sampleCount: number;
    createdAt: string;
    sourceForecastRunUuid?: string;
};
/** Scatter point. */
export type AppModelScatterPoint = {
    input: number;
    output: number;
};
/** Sensitivity. */
export type AppModelSensitivity = {
    output: string;
    inputs: AppModelInputSensitivity[];
};
/** Runs of an uncertainty model. */
export declare class MeasurementUncertaintyModelRuns {
    private readonly request;
    constructor(request: ApiRequester);
    /**
     * Run an uncertainty model.
     * @param modelUuid Tenant-scoped uncertainty model UUID.
     */
    createRun(modelUuid: string, body: AppModelRunRequest, options?: RequestOptions): Promise<AppModelRun>;
    /**
     * List an uncertainty model's runs.
     * @param modelUuid Tenant-scoped uncertainty model UUID.
     */
    listRuns(modelUuid: string, options?: RequestOptions): Promise<UncertaintyModelRunList>;
    /**
     * Get an uncertainty model run.
     * @param modelUuid Tenant-scoped uncertainty model UUID.
     * @param runUuid Uncertainty model run UUID.
     */
    getRun(modelUuid: string, runUuid: string, options?: RequestOptions): Promise<AppModelRun>;
}
