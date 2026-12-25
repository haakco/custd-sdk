import { type ApiRequester, type RequestOptions } from "./request.js";
import type { WorkflowTimingEvaluationArtifact } from "./shared-types.js";
/** Duration evaluation outcome counts. */
export type PredictionDurationEvaluationOutcomeCounts = {
    eligible: number;
    skipped: number;
    cancelled: number;
    notRun: number;
    censored: number;
};
/** Duration evaluation request. */
export type PredictionDurationEvaluationRequest = {
    planUuid: string;
    semanticKey: string;
    asOf?: string;
    limit?: number;
    predictionVersionUuid?: string;
    windowStart?: string;
};
/** Duration evaluation response. */
export type PredictionDurationEvaluation = {
    definitionUuid: string;
    planUuid: string;
    semanticKey: string;
    artifact: WorkflowTimingEvaluationArtifact;
    outcomes: PredictionDurationEvaluationOutcomeCounts;
    versionEvidence: PredictionDurationEvaluationVersionEvidence;
};
/** Duration evaluation version. */
export type PredictionDurationEvaluationVersion = {
    uuid: string;
    versionNumber: number;
    status: string;
    createdAt: string;
};
/** Duration evaluation version evidence. */
export type PredictionDurationEvaluationVersionEvidence = {
    selected: PredictionDurationEvaluationVersion;
    history: PredictionDurationEvaluationVersionHistory;
    activeVersionUuid?: string;
};
/** Duration evaluation version history. */
export type PredictionDurationEvaluationVersionHistory = {
    items: PredictionDurationEvaluationVersionHistoryEntry[];
};
/** Duration evaluation version history entry. */
export type PredictionDurationEvaluationVersionHistoryEntry = {
    versionUuid: string;
    transitionKind: string;
    fromStatus: string;
    toStatus: string;
    actor: string;
    reason: string;
    transitionedAt: string;
};
/** Measurement prediction activate request. */
export type PredictionActivateRequest = {
    version_uuid: string;
    reason?: string;
};
/** Measurement prediction definition. */
export type PredictionDefinition = {
    uuid: string;
    project_kind: PredictionProjectKind;
    definition_key: string;
    display_name: string;
    /** Send this value to update the definition; an older one is refused. */
    revision: number;
    status: string;
    schedule_kind: string;
    is_paused: boolean;
    created_at: string;
    updated_at: string;
    active_version_uuid?: string;
    candidate_version_count?: number;
    candidate_version_uuid?: string;
    default_horizon_seconds?: number;
    description?: string;
};
/** Measurement prediction definition create request. */
export type PredictionDefinitionCreateRequest = {
    definition_key: string;
    display_name: string;
    description?: string;
    project_kind?: PredictionProjectKind;
};
/** Measurement prediction definition create request project kind. */
export type PredictionProjectKind = "deadline_forecast" | "runway_forecast" | "decision_analysis" | "calibration" | "duration" | "event_probability";
/** Measurement prediction definition list response. */
export type PredictionDefinitionListResponse = {
    items: PredictionDefinition[];
    next_page_token?: string;
};
/** Measurement prediction definition update request. */
export type PredictionDefinitionUpdateRequest = {
    definition_key: string;
    revision: number;
    description?: string;
    display_name?: string;
};
/** Measurement prediction evaluation summary. */
export type PredictionEvaluationSummary = {
    window_start_at: string;
    window_end_at: string;
    resolved_run_count: number;
    positive_count: number;
    negative_count: number;
    sparse_bucket_count: number;
    brier_score?: number;
    log_loss?: number;
};
/** Measurement prediction outcome list response. */
export type PredictionOutcomeListResponse = {
    outcomes: PredictionOutcomeSummary[];
};
/** Measurement prediction outcome summary. */
export type PredictionOutcomeSummary = {
    run_uuid: string;
    resolution: string;
    outcome_kind: string;
    observed_value: number;
    is_late_evidence: boolean;
    resolved_at?: string;
};
/** Measurement prediction pause request. */
export type PredictionPauseRequest = {
    reason?: string;
};
/** Measurement prediction run list response. */
export type PredictionRunListResponse = {
    runs: PredictionRunSummary[];
};
/** Measurement prediction run now request. */
export type PredictionRunNowRequest = {
    worker_id?: string;
};
/** Measurement prediction run summary. */
export type PredictionRunSummary = {
    run_uuid: string;
    as_of_at: string;
    horizon_end_at: string;
    output: number;
    baseline: number;
    override_applied: boolean;
    input_hash: string;
    engine_version: string;
    warning_count: number;
    generated_at: string;
    duration_milliseconds?: number;
};
/** Measurement prediction threshold event. */
export type PredictionThresholdEvent = {
    version_uuid: string;
    hysteresis_state: string;
    direction: string;
    observed_value: number;
    threshold: number;
    trigger_run_uuid: string;
    dedup_key: string;
    emitted_at: string;
};
/** Measurement prediction threshold event list response. */
export type PredictionThresholdEventListResponse = {
    events: PredictionThresholdEvent[];
};
/** Measurement prediction version. */
export type PredictionVersion = {
    uuid: string;
    version_uuid: string;
    version_number: number;
    version_status: string;
    definition_hash: string;
    /**
     * The prediction's rules. For an event probability: baseline, clamp_min, clamp_max, output_kind,
     * horizon_seconds, evaluation_delay_seconds, features, cooldown, thresholds, override and outcome. For a
     * duration: schema_version, method, method_version, prior_weight and minimum_history.
     */
    definition: Record<string, unknown>;
    feature_count: number;
    source_count: number;
    created_by: string;
    created_at: string;
};
/** Measurement prediction version publish request. */
export type PredictionVersionPublishRequest = {
    /**
     * The prediction's rules. For an event probability: baseline, clamp_min, clamp_max, output_kind,
     * horizon_seconds, evaluation_delay_seconds, features, cooldown, thresholds, override and outcome. For a
     * duration: schema_version, method, method_version, prior_weight and minimum_history.
     */
    definition: Record<string, unknown>;
    created_by?: string;
};
/** Measurement signal source. */
export type PredictionSignalSource = {
    uuid: string;
    source_key: string;
    source_mode: string;
    display_name: string;
    source_status: string;
    is_paused: boolean;
    created_at: string;
    updated_at: string;
    consecutive_failed_count: number;
    description?: string;
    last_succeeded_at?: string;
    poll_interval_seconds?: number;
};
/** Measurement signal source create request. */
export type PredictionSignalSourceCreateRequest = {
    source_key: string;
    source_mode: PredictionSignalSourceCreateRequestSourceMode;
    /** event_push needs producer_code, other modes need url. */
    configuration: PredictionSourceConfig;
    description?: string;
    display_name?: string;
    /** Default 60. 60 to 604800. */
    poll_interval_seconds?: number;
};
/** Measurement signal source create request source mode. */
export type PredictionSignalSourceCreateRequestSourceMode = "event_push" | "http_json" | "rss_atom";
/** Measurement signal source list response. */
export type PredictionSignalSourceListResponse = {
    sources: PredictionSignalSource[];
    next_page_token?: string;
};
/** Source config. */
export type PredictionSourceConfig = {
    conditional?: boolean;
    etag_enabled?: boolean;
    feed_channel_title?: string;
    field_mapping?: Record<string, string>;
    item_selector?: string;
    producer_code?: string;
    url?: string;
};
/** Prediction definitions and signal sources. */
export declare class PredictionAdminClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** Create a tenant-scoped prediction definition (draft). */
    createDefinition(companySlug: string, body: PredictionDefinitionCreateRequest, options?: RequestOptions): Promise<PredictionDefinition>;
    /**
     * List tenant-scoped prediction definitions.
     * @param pageSize 1 to 200. Default 50.
     */
    listDefinitions(companySlug?: string, pageSize?: number, pageToken?: string, options?: RequestOptions): Promise<PredictionDefinitionListResponse>;
    /** Get a tenant-scoped prediction definition. */
    getDefinition(companySlug: string, definitionUuid: string, options?: RequestOptions): Promise<PredictionDefinition>;
    /** Update a tenant-scoped prediction definition draft. */
    updateDefinition(companySlug: string, definitionUuid: string, body: PredictionDefinitionUpdateRequest, options?: RequestOptions): Promise<PredictionDefinition>;
    /** Activate an immutable version (writes partial-unique-index active row). */
    activateVersion(companySlug: string, definitionUuid: string, body: PredictionActivateRequest, options?: RequestOptions): Promise<PredictionVersion>;
    /** Archive a tenant-scoped prediction definition while retaining its history. */
    archiveDefinition(companySlug: string, definitionUuid: string, body?: PredictionPauseRequest, options?: RequestOptions): Promise<void>;
    /** Evaluate tenant-scoped duration history with chronological rolling-origin folds. */
    evaluateDurationHistory(companySlug: string, definitionUuid: string, body: PredictionDurationEvaluationRequest, options?: RequestOptions): Promise<PredictionDurationEvaluation>;
    /** Get the latest bounded evaluation summary. */
    getEvaluation(companySlug: string, definitionUuid: string, options?: RequestOptions): Promise<PredictionEvaluationSummary>;
    /**
     * List bounded prediction outcome history.
     * @param pageSize 1 to 200. Default 50.
     */
    listOutcomes(companySlug: string, definitionUuid: string, pageSize?: number, options?: RequestOptions): Promise<PredictionOutcomeListResponse>;
    /** Pause tenant-scoped prediction runs. */
    pauseDefinition(companySlug: string, definitionUuid: string, body?: PredictionPauseRequest, options?: RequestOptions): Promise<void>;
    /** Compile and publish a candidate version (immutable). */
    publishVersion(companySlug: string, definitionUuid: string, body: PredictionVersionPublishRequest, options?: RequestOptions): Promise<PredictionVersion>;
    /** Resume tenant-scoped prediction runs. */
    resumeDefinition(companySlug: string, definitionUuid: string, body?: PredictionPauseRequest, options?: RequestOptions): Promise<void>;
    /** Enqueue a forced evaluation through the scheduler. */
    runNow(companySlug: string, definitionUuid: string, body?: PredictionRunNowRequest, options?: RequestOptions): Promise<void>;
    /**
     * List bounded prediction run history.
     * @param pageSize 1 to 200. Default 50.
     */
    listRuns(companySlug: string, definitionUuid: string, pageSize?: number, options?: RequestOptions): Promise<PredictionRunListResponse>;
    /**
     * List durable prediction threshold events.
     * @param pageSize 1 to 200. Default 50.
     */
    listThresholdEvents(companySlug: string, definitionUuid: string, pageSize?: number, options?: RequestOptions): Promise<PredictionThresholdEventListResponse>;
    /** Get an immutable prediction definition version. */
    getVersion(companySlug: string, definitionUuid: string, versionUuid: string, options?: RequestOptions): Promise<PredictionVersion>;
    /** Create a tenant-scoped signal source. */
    createSignalSource(companySlug: string, body: PredictionSignalSourceCreateRequest, options?: RequestOptions): Promise<PredictionSignalSource>;
    /**
     * List tenant-scoped signal sources.
     * @param pageSize 1 to 200. Default 50.
     */
    listSignalSources(companySlug?: string, pageSize?: number, pageToken?: string, options?: RequestOptions): Promise<PredictionSignalSourceListResponse>;
    /** Get a tenant-scoped signal source. */
    getSignalSource(companySlug: string, sourceUuid: string, options?: RequestOptions): Promise<PredictionSignalSource>;
    /** Activate a tenant-scoped signal source. */
    activateSignalSource(companySlug: string, sourceUuid: string, options?: RequestOptions): Promise<void>;
    /** Archive a tenant-scoped signal source while retaining its history. */
    archiveSignalSource(companySlug: string, sourceUuid: string, options?: RequestOptions): Promise<void>;
}
