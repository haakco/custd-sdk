import { type ApiRequester, type RequestOptions } from "./request.js";
import type { PackDefinition, PresentationPresetSelection, RenderedMetricValue, RenderedWidgetData, ReportingFilter } from "./shared-types.js";
/** Kind of a listed setup template. */
export type ReportingPackSetupTemplateKind = "managed_audit_security" | "commerce_funnel" | "export_health" | "performance_timing" | "source_investigation" | "log_observability" | "app_traffic";
/** Executive comparison result. */
export type ExecutiveComparisonResult = {
    basis: ExecutiveComparisonResultBasis;
    label: string;
    available: boolean;
    percentChange?: number;
    targetValue?: number;
    value?: RenderedMetricValue;
};
/** Executive comparison result basis. */
export type ExecutiveComparisonResultBasis = "none" | "previous-period" | "target";
/** Executive confidence. */
export type ExecutiveConfidence = {
    status: ExecutiveConfidenceStatus;
    coverage: string;
    completeness: string;
    freshness: string;
    warnings?: string[];
};
/** Executive confidence status. */
export type ExecutiveConfidenceStatus = "healthy" | "partial" | "unavailable" | "unknown";
/** Executive period. */
export type ExecutivePeriod = {
    label: string;
    from?: string;
    to?: string;
};
/** Executive primary result. */
export type ExecutivePrimaryResult = {
    label: string;
    unit: string;
    scope: string;
    value: RenderedMetricValue;
    periodTotal: RenderedMetricValue;
};
/** Executive report. */
export type ExecutiveReport = {
    recipe: ExecutiveReportRecipe;
    tenantDisplayName: string;
    title: string;
    primary: ExecutivePrimaryResult;
    comparison: ExecutiveComparisonResult;
    confidence: ExecutiveConfidence;
    period: ExecutivePeriod;
    generatedAt: string;
    asOf: string;
    actions?: string[];
    findings?: string[];
    supportingWidgets?: string[];
};
/** Executive report recipe. */
export type ExecutiveReportRecipe = "blank" | "weekly-performance" | "operations-health" | "forecast-decision";
/** Log observability bindings. */
export type LogObservabilityBindings = {
    eventType: string;
    severityField: string;
    resourceField: string;
};
/** Query request. */
export type ReportingPackPreviewQueryHint = {
    /** 1 to 128 characters. */
    template: string;
    /** 1 to 32 items. */
    metrics: string[];
    comparison?: ReportingPackPreviewQueryHintComparison;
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
export type ReportingPackPreviewQueryHintComparison = "previous_period" | "previous_year";
/** Reporting pack draft. */
export type ReportingPackDraft = {
    id: number;
    definition: PackDefinition;
    revision: number;
    createdAt: string;
    updatedAt: string;
    validationError?: string;
};
/** Reporting pack draft create request. */
export type ReportingPackDraftCreateRequest = {
    definition: PackDefinition;
};
/** Reporting pack draft list response. */
export type ReportingPackDraftListResponse = {
    drafts: ReportingPackDraft[];
};
/** Reporting pack draft update request. */
export type ReportingPackDraftUpdateRequest = {
    expectedRevision: number;
    definition: PackDefinition;
};
/** Reporting pack generation. */
export type ReportingPackGeneration = {
    id: number;
    definition: PackDefinition;
    generationNumber: number;
    state: string;
    sourceDraftId: number;
    createdAt: string;
};
/** Reporting pack generation acknowledgement status. */
export type ReportingPackGenerationAcknowledgement = {
    consumer: string;
    accepted: boolean;
    observedGenerationId: number;
    observedAt: string;
    errorDetail?: string;
};
/** Reporting pack generation status. */
export type ReportingPackGenerationStatusResponse = {
    generation: ReportingPackGenerationStatusDetail;
    acknowledgements: ReportingPackGenerationAcknowledgement[];
};
/** Reporting pack generation status generation. */
export type ReportingPackGenerationStatusDetail = {
    id: number;
    state: string;
    packKey: string;
    generationNumber: number;
};
/** Reporting pack generation validity. */
export type ReportingPackGenerationValidity = {
    id: number;
    packKey: string;
    generationNumber: number;
    state: string;
    validationError?: string;
};
/** Reporting pack generation validity list response. */
export type ReportingPackGenerationValidityListResponse = {
    generations: ReportingPackGenerationValidity[];
};
/** Reporting pack materialization provenance. */
export type ReportingPackMaterializationProvenance = {
    status: string;
    definitionFingerprint: string;
    sourceCoverageCount: number;
};
/** Reporting pack preview request. */
export type ReportingPackPreviewRequest = {
    tenantSlug: string;
    definition: PackDefinition;
    query: ReportingPackPreviewQueryHint;
};
/** Reporting pack preview response. */
export type ReportingPackPreviewResponse = {
    data: RenderedWidgetData;
    executive?: ExecutiveReport;
    presentation?: PresentationPresetSelection;
};
/** Reporting pack rollup provenance. */
export type ReportingPackRollupProvenance = {
    generationId: number;
    tenantSlug: string;
    definitionFingerprint: string;
    materializations: ReportingPackMaterializationProvenance[];
};
/** Reporting pack setup template. */
export type ReportingPackSetupTemplate = {
    kind: ReportingPackSetupTemplateKind;
    displayName: string;
    definition: PackDefinition;
    bindings: ReportingPackSetupBindingField[];
};
/** Reporting pack setup template bind request. */
export type ReportingPackSetupTemplateBindRequest = {
    /** Only for a template that lists binding fields. */
    bindings?: LogObservabilityBindings;
};
/** Reporting pack setup template bind response. */
export type ReportingPackSetupTemplateBindResponse = {
    kind: ReportingPackSetupTemplateKind;
    definition: PackDefinition;
};
/** Reporting pack setup template list response. */
export type ReportingPackSetupTemplateListResponse = {
    templates: ReportingPackSetupTemplate[];
};
/** Reporting pack validation response. */
export type ReportingPackValidateResponse = {
    valid: boolean;
};
/** Setup binding field. */
export type ReportingPackSetupBindingField = {
    key: string;
    label: string;
    required: boolean;
};
/** Reporting packs: drafts, publishing and generations. */
export declare class AdminReportingPacksNamespace {
    private readonly request;
    constructor(request: ApiRequester);
    /** Create reporting pack draft. */
    createDraft(body: ReportingPackDraftCreateRequest, options?: RequestOptions): Promise<ReportingPackDraft>;
    /** List reporting pack drafts. */
    listDrafts(options?: RequestOptions): Promise<ReportingPackDraftListResponse>;
    /** Get tenant-owned reporting pack draft. */
    getDraft(draftId: string, options?: RequestOptions): Promise<ReportingPackDraft>;
    /** Update reporting pack draft. */
    updateDraft(draftId: string, body: ReportingPackDraftUpdateRequest, options?: RequestOptions): Promise<ReportingPackDraft>;
    /** Publish reporting pack candidate. */
    publish(draftId: string, options?: RequestOptions): Promise<ReportingPackGeneration>;
    /** Restart reporting pack draft into a fresh revision. */
    restart(draftId: string, options?: RequestOptions): Promise<ReportingPackDraft>;
    /** List serving reporting pack generation validity. */
    listGenerationValidity(options?: RequestOptions): Promise<ReportingPackGenerationValidityListResponse>;
    /** Get immutable reporting pack generation. */
    getGeneration(generationId: string, options?: RequestOptions): Promise<ReportingPackGeneration>;
    /** Request reporting pack rollback. */
    rollbackGeneration(generationId: string, options?: RequestOptions): Promise<ReportingPackGeneration>;
    /** Get tenant-scoped reporting pack rollup provenance. */
    getRollupProvenance(generationId: string, options?: RequestOptions): Promise<ReportingPackRollupProvenance>;
    /** Get reporting pack generation activation status. */
    getGenerationStatus(generationId: string, options?: RequestOptions): Promise<ReportingPackGenerationStatusResponse>;
    /** Preview reporting pack draft. */
    preview(body: ReportingPackPreviewRequest, options?: RequestOptions): Promise<ReportingPackPreviewResponse>;
    /** List reviewed reporting pack setup templates. */
    listSetupTemplates(options?: RequestOptions): Promise<ReportingPackSetupTemplateListResponse>;
    /**
     * Bind a reviewed setup template to client fields.
     * @param kind Kind of a listed setup template.
     */
    bindSetupTemplate(kind: ReportingPackSetupTemplateKind, body: ReportingPackSetupTemplateBindRequest, options?: RequestOptions): Promise<ReportingPackSetupTemplateBindResponse>;
    /** Validate reporting pack. */
    validate(body: ReportingPackDraftCreateRequest, options?: RequestOptions): Promise<ReportingPackValidateResponse>;
}
