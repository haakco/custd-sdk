import { type ApiRequester, type RequestOptions } from "./request.js";
/** Measurement prediction definition list. */
export type PredictionDefinitionReadList = {
    items: PredictionDefinitionRead[];
};
/** Measurement prediction definition row. */
export type PredictionDefinitionRead = {
    uuid: string;
    definitionKey: string;
    displayName: string;
    status: string;
    isPaused: boolean;
    updatedAt: string;
};
/** Measurement prediction evaluation row. */
export type PredictionEvaluationRead = {
    windowStartAt: string;
    windowEndAt: string;
    resolvedRunCount: number;
    positiveCount: number;
    negativeCount: number;
    sparseBucketCount: number;
    brierScore?: number;
    logLoss?: number;
};
/** Measurement prediction outcome list. */
export type PredictionOutcomeReadList = {
    items: PredictionOutcomeRead[];
};
/** Measurement prediction outcome row. */
export type PredictionOutcomeRead = {
    runUuid: string;
    resolution: string;
    outcomeKind: string;
    observedValue: number;
    isLateEvidence: boolean;
    resolvedAt?: string;
};
/** Measurement prediction run list. */
export type PredictionRunReadList = {
    items: PredictionRunRead[];
};
/** Measurement prediction run row. */
export type PredictionRunRead = {
    runUuid: string;
    asOf: string;
    horizonEnd: string;
    output: number;
    baseline: number;
    overrideApplied: boolean;
    inputHash: string;
    contributionCount: number;
    generatedAt: string;
};
/** Published predictions and their results. */
export declare class MeasurementPredictionReads {
    private readonly request;
    constructor(request: ApiRequester);
    /** List prediction definitions. */
    listDefinitions(options?: RequestOptions): Promise<PredictionDefinitionReadList>;
    /**
     * Get a prediction definition.
     * @param definitionUuid Tenant-scoped prediction definition UUID.
     */
    getDefinition(definitionUuid: string, options?: RequestOptions): Promise<PredictionDefinitionRead>;
    /**
     * Get a prediction definition's latest evaluation.
     * @param definitionUuid Tenant-scoped prediction definition UUID.
     */
    getLatestEvaluation(definitionUuid: string, options?: RequestOptions): Promise<PredictionEvaluationRead>;
    /**
     * List a prediction definition's outcomes.
     * @param definitionUuid Tenant-scoped prediction definition UUID.
     */
    listOutcomes(definitionUuid: string, options?: RequestOptions): Promise<PredictionOutcomeReadList>;
    /**
     * List a prediction definition's runs.
     * @param definitionUuid Tenant-scoped prediction definition UUID.
     * @param since Only runs generated at or after this RFC 3339 time.
     */
    listRuns(definitionUuid: string, since?: string, options?: RequestOptions): Promise<PredictionRunReadList>;
}
