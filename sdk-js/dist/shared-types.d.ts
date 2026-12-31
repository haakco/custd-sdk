/** Accounting contract. */
export type AccountingContract = {
    version: number;
    usageMetric: string;
    schedules: SteppedRateSchedule[];
    allocations?: AllocationRule[];
};
/** Activation rule. */
export type ActivationRule = {
    key: string;
    identity: ActivationRuleIdentity;
    predicate: MatchPredicate;
    cohortWindowDays: number;
};
/** Activation rule identity. */
export type ActivationRuleIdentity = "subject" | "session" | "correlation";
/** Activity rule. */
export type ActivityRule = {
    key: string;
    identity: ActivityRuleIdentity;
    bucketDays: number;
};
/** Activity rule identity. */
export type ActivityRuleIdentity = "subject" | "session" | "correlation";
/** Address. */
export type ApplicationProfileAddress = {
    country?: string;
    formatted?: string;
    locality?: string;
    postalCode?: string;
    region?: string;
    streetAddress?: string;
};
/** Alert member. */
export type AlertMember = {
    userUuid: string;
    name: string;
    email: string;
};
/** Allocation rule. */
export type AllocationRule = {
    key: string;
    sourceSeriesKey: string;
    targets: AllocationTarget[];
    rounding: RoundingPolicy;
};
/** Allocation target. */
export type AllocationTarget = {
    seriesKey: string;
    weight: number;
};
/** Asset hierarchy. */
export type AssetHierarchy = {
    version: number;
    tenantKey: string;
    nodes: AssetNode[];
    edges?: AssetHierarchyEdge[];
    maxDepth?: number;
};
/** Asset hierarchy edge. */
export type AssetHierarchyEdge = {
    tenantKey: string;
    parentKey: string;
    childKey: string;
    mode: AssetHierarchyEdgeMode;
};
/** Asset hierarchy edge mode. */
export type AssetHierarchyEdgeMode = "inclusive" | "exclusive" | "informational";
/** Asset node. */
export type AssetNode = {
    tenantKey: string;
    key: string;
    label: string;
};
/** Campaign email revision. */
export type CampaignEmailRevision = {
    revision: string;
    artifactJson: string;
    publishedAt: string;
};
/** Campaign render result. */
export type CampaignEmailRenderResult = {
    companyUuid: string;
    companySlug: string;
    subject: string;
    html: string;
    text: string;
};
/** Campaign test selection. */
export type CampaignEmailSelection = {
    revision: string;
    values: Record<string, string>;
};
/** Search data provider. */
export type SiteSearchProvider = "google" | "bing";
/** Dashboard definition. */
export type PackDashboardDefinition = {
    key: string;
    title: string;
    defaultRange: string;
    refreshSeconds: number;
    requiredScopes: string[];
    widgets: PackWidgetDefinition[];
    description?: string;
    executive?: ExecutiveReportDefinition;
    exportFormats?: PackDashboardDefinitionExportFormats[];
    group?: string;
    interactions?: DashboardInteractionRule[];
    packKey?: string;
    sections?: ReportSectionDefinition[];
    sharePolicy?: DashboardSharePolicy;
};
/** Dashboard definition export formats. */
export type PackDashboardDefinitionExportFormats = "csv" | "xlsx" | "html" | "pdf" | "svg" | "png" | "parquet" | "manifest";
/** Dashboard interaction rule. */
export type DashboardInteractionRule = {
    key: string;
    sourceWidget: string;
    targetWidget: string;
    dimension: string;
    action: DashboardInteractionRuleAction;
    linkedFilterGroup: string;
    resetBehavior: DashboardInteractionRuleResetBehavior;
    comparisonPreset?: DashboardInteractionRuleComparisonPreset;
};
/** Dashboard interaction rule action. */
export type DashboardInteractionRuleAction = "filter" | "drill_down";
/** Dashboard interaction rule comparison preset. */
export type DashboardInteractionRuleComparisonPreset = "previous_period" | "previous_year";
/** Dashboard interaction rule reset behavior. */
export type DashboardInteractionRuleResetBehavior = "interaction" | "dashboard";
/** Dashboard share policy. */
export type DashboardSharePolicy = {
    comparisonPresets?: DashboardSharePolicyComparisonPresets[];
    relativeRanges?: DashboardSharePolicyRelativeRanges[];
};
/** Dashboard share policy comparison presets. */
export type DashboardSharePolicyComparisonPresets = "previous_period" | "previous_year";
/** The last that many days, such as 7d. */
export type DashboardSharePolicyRelativeRanges = "1d" | "7d" | "14d" | "30d" | "90d";
/** Data space entitlement state. */
export type DataSpaceEntitlementState = {
    enabled: boolean;
    activeDataSpaces: number;
    maxActiveDataSpaces: number;
    maxActiveProducersPerDataSpace: number;
};
/** Discovery document. */
export type AppDiscoveryDocument = {
    apiBaseUrl: string;
    host: string;
    siteUuid: string;
    browserKey: string;
    environment: string;
    capabilities: string[];
    identityMode: AppDiscoveryDocumentIdentityMode;
    allowedOrigins: string[];
    appServerUrl?: string;
    nativeSignIn?: AppDiscoveryNativeSignIn;
    pageViewSchemaVersion?: string;
    signIn?: AppDiscoverySignIn;
};
/** Discovery document identity mode. */
export type AppDiscoveryDocumentIdentityMode = "cookieless" | "extended";
/** Discovery native sign in. */
export type AppDiscoveryNativeSignIn = {
    issuer: string;
    authorizationEndpoint: string;
    tokenEndpoint: string;
    endSessionEndpoint: string;
    deviceEndpoint: string;
    clientId: string;
    audience: string;
    redirectUris: string[];
    customScheme?: string;
};
/** Discovery sign in. */
export type AppDiscoverySignIn = {
    issuer: string;
    authorizationEndpoint: string;
    tokenEndpoint: string;
    endSessionEndpoint: string;
    clientId: string;
    audience: string;
    redirectUri: string;
    postLogoutRedirectUri: string;
};
/** Domain holding state. */
export declare const DomainHoldingState: {
    readonly Held: "held";
    readonly Releasing: "releasing";
    readonly Released: "released";
};
/** Domain holding state. */
export type DomainHoldingState = (typeof DomainHoldingState)[keyof typeof DomainHoldingState];
/** Domain holding surface. */
export declare const DomainHoldingSurface: {
    readonly App: "app";
    readonly SignIn: "sign_in";
    readonly ReplyEmail: "reply_email";
    readonly CompanyDomain: "company_domain";
};
/** Domain holding surface. */
export type DomainHoldingSurface = (typeof DomainHoldingSurface)[keyof typeof DomainHoldingSurface];
/** Duration forecast definition. */
export type DurationForecastDefinition = {
    schema_version: string;
    method: DurationForecastMethod;
    method_version: string;
    prior_weight: number;
    minimum_history: number;
};
/** Duration forecast definition method. */
export type DurationForecastMethod = "nominal" | "duration_shrinkage";
/** Duration forecast evaluation. */
export type DurationForecastEvaluation = {
    fold_count: number;
    primary_metric: string;
    metrics: DurationForecastEvaluationMetrics;
    folds: DurationForecastEvaluationFold[];
    input_hash: string;
    as_of: string;
    tenant_id: string;
    project_id: string;
    series_id: string;
    definition: DurationForecastDefinition;
    minimum_training_history: number;
};
/** Duration forecast evaluation artifact. */
export type WorkflowTimingEvaluationArtifact = {
    schema_version: string;
    source: string;
    prediction_version_uuid: string;
    evaluation: DurationForecastEvaluation;
    content_sha256: string;
};
/** Duration forecast evaluation fold. */
export type DurationForecastEvaluationFold = {
    fold_number: number;
    held_out_run_id: string;
    observed_at: string;
    training_sample_count: number;
    actual_ms: number;
    nominal_point_ms: number;
    shrinkage_point_ms: number;
    nominal_absolute_error_ms: number;
    shrinkage_absolute_error_ms: number;
    shrinkage_interval: DurationForecastInterval;
};
/** Duration forecast evaluation metric. */
export type DurationForecastEvaluationMetric = {
    method: DurationForecastMethod;
    evaluated_fold_count: number;
    mean_absolute_error_ms: number;
    interval: DurationForecastIntervalEvaluation;
};
/** Duration forecast evaluation metrics. */
export type DurationForecastEvaluationMetrics = {
    nominal: DurationForecastEvaluationMetric;
    shrinkage: DurationForecastEvaluationMetric;
};
/** Duration forecast interval. */
export type DurationForecastInterval = {
    p10_ms?: number;
    p90_ms?: number;
};
/** Duration forecast interval evaluation. */
export type DurationForecastIntervalEvaluation = {
    available_fold_count: number;
    covered_fold_count: number;
    coverage: number;
    mean_width_ms: number;
};
/** Email delivery recipient. */
export type ReportingEmailDeliveryRecipient = {
    recipientId: string;
    outcome: ReportingEmailDeliveryRecipientOutcome;
    occurredAt: string;
    deliveryRoute?: ReportingEmailDeliveryRoute;
};
/** Email delivery recipient delivery route. */
export type ReportingEmailDeliveryRoute = "shared_pool" | "dedicated" | "mailbox";
/** Email delivery recipient outcome. */
export type ReportingEmailDeliveryRecipientOutcome = "deferred" | "remote_accepted" | "terminal_failure" | "spam_complaint";
/** Email delivery recipients. */
export type ReportingEmailDelivery = {
    complete: boolean;
    recipients: ReportingEmailDeliveryRecipient[];
};
/** Event rollup dimension. */
export type EventRollupDimension = {
    slot: string;
    lookups: string[];
};
/** Executive report definition. */
export type ExecutiveReportDefinition = {
    comparisonBasis: ExecutiveReportDefinitionComparisonBasis;
    recipe: ExecutiveReportDefinitionRecipe;
    primaryWidgetKey: string;
    primaryMetricKey: string;
    primaryLabel: string;
    primaryUnit: string;
    scopeLabel: string;
    actions?: string[];
    comparisonLabel?: string;
    findings?: string[];
    supportingWidgetKeys?: string[];
    targetUnit?: string;
    targetValue?: number;
};
/** Executive report definition comparison basis. */
export type ExecutiveReportDefinitionComparisonBasis = "none" | "previous-period" | "target";
/** Executive report definition recipe. */
export type ExecutiveReportDefinitionRecipe = "blank" | "weekly-performance" | "operations-health" | "forecast-decision";
/** Exported name source. */
export declare const ProtectedDomainSource: {
    readonly Ranking: "ranking";
    readonly Operator: "operator";
};
/** Exported name source. */
export type ProtectedDomainSource = (typeof ProtectedDomainSource)[keyof typeof ProtectedDomainSource];
/** Filter definition. */
export type FilterDefinition = {
    dimension: string;
    operators: FilterDefinitionOperators[];
};
/** Filter definition operators. */
export type FilterDefinitionOperators = "eq" | "neq" | "in" | "contains";
/** Finding severity. */
export type SiteFindingSeverity = "high" | "medium" | "low" | "info";
/** Flow rule. */
export type FlowRule = {
    key: string;
    correlationSelector: string;
    familySelector: string;
    stepSelector: string;
    startMarkers: string[];
    completionMarkers: string[];
    includeUncorrelated: boolean;
    familyValue?: string;
};
/** A new sample about every 10, 15 or 30 seconds. */
export type ResourceUsageSpeed = "fastest" | "standard" | "relaxed";
/** The window, ending now. */
export type ResourceUsageRange = "1h" | "6h" | "24h" | "7d" | "30d";
/** UTC day or current or previous UTC month. */
export type SiteAIUsagePeriod = "day" | "month" | "previous-month";
/** Report template; default full. */
export declare const SiteReportTemplate: {
    readonly Executive: "executive";
    readonly Full: "full";
};
/** Report template; default full. */
export type SiteReportTemplate = (typeof SiteReportTemplate)[keyof typeof SiteReportTemplate];
/** Identity selectors. */
export type IdentitySelectors = {
    cohort?: SelectorDefinition;
    correlation?: SelectorDefinition;
    entity?: SelectorDefinition;
    session?: SelectorDefinition;
    subject?: SelectorDefinition;
};
/** Input source. */
export type AppModelInputSource = {
    kind: AppModelSourceKind;
    projectUuid: string;
    field: AppModelForecastField;
};
/** Input source field. */
export declare const APP_MODEL_FORECAST_FIELDS: {
    readonly completionDays: "completion_days";
    readonly deadlineProbability: "deadline_probability";
    readonly ratePerDay: "rate_per_day";
};
/** Input source field. */
export type AppModelForecastField = (typeof APP_MODEL_FORECAST_FIELDS)[keyof typeof APP_MODEL_FORECAST_FIELDS];
/** Input source kind. */
export declare const APP_MODEL_SOURCE_KINDS: {
    readonly counterForecast: "counter_forecast";
};
/** Input source kind. */
export type AppModelSourceKind = (typeof APP_MODEL_SOURCE_KINDS)[keyof typeof APP_MODEL_SOURCE_KINDS];
/** Lighthouse metrics. */
export type SiteLighthouseMetrics = {
    cumulativeLayoutShift?: number;
    firstContentfulPaintMs?: number;
    largestContentfulPaintMs?: number;
    speedIndexMs?: number;
    totalBlockingTimeMs?: number;
};
/** Lighthouse page comparison profile. */
export type SiteLighthouseProfile = "desktop" | "mobile";
/** Lighthouse scores. */
export type SiteLighthouseScores = {
    accessibility?: number;
    bestPractices?: number;
    performance?: number;
    seo?: number;
};
/** Machine access area setting area. */
export declare const MACHINE_ACCESS_AREAS: {
    readonly sites: "sites";
    readonly reporting: "reporting";
    readonly privacyErasure: "privacy_erasure";
    readonly destructiveJobs: "destructive_jobs";
    readonly usersAccess: "users_access";
    readonly provisioning: "provisioning_credentials";
    readonly ingestSchemas: "ingest_schemas";
    readonly usageBilling: "usage_billing";
};
/** Machine access area setting area. */
export type MachineAccessArea = (typeof MACHINE_ACCESS_AREAS)[keyof typeof MACHINE_ACCESS_AREAS];
/** Match predicate. */
export type MatchPredicate = {
    selector: string;
    anyOf?: string[];
    exact?: string;
    nonEmpty?: boolean;
    pattern?: string;
};
/** Narrative block. */
export type NarrativeBlock = {
    text: string;
    references?: NarrativeValueReference[];
};
/** Narrative value reference. */
export type NarrativeValueReference = {
    widgetKey: string;
    value: NarrativeValueReferenceValue;
};
/** Narrative value reference value. */
export type NarrativeValueReferenceValue = "primary" | "delta";
/** Numeric selector. */
export type NumericSelector = {
    selector: string;
    type: NumericSelectorType;
    unit: RenderedUnit;
};
/** Numeric selector type. */
export type NumericSelectorType = "string" | "integer" | "number";
/** Numeric selector unit. */
export type RenderedUnit = "currency_per_unit" | "count" | "milliseconds" | "bytes" | "percent" | "currency" | "W" | "kW" | "Wh" | "kWh" | "V" | "A" | "L" | "Cel" | "L/s" | "score";
/** Observation asset. */
export type ObservationAsset = {
    key: string;
    label: string;
};
/** Observation contract. */
export type ObservationContract = {
    version: number;
    sources: ObservationSource[];
    assets: ObservationAsset[];
    series: SemanticSeries[];
};
/** Observation source. */
export type ObservationSource = {
    key: string;
    label: string;
};
/** Pack. */
export type PackDefinition = {
    key: string;
    displayName: string;
    owner: string;
    version: number;
    enabled: boolean;
    eventTypes: string[];
    metrics: PackMetric[];
    dimensions: PackDimension[];
    templates: PackTemplate[];
    trust: TrustDiagnostics;
    proof: ProofProfile;
    accounting?: AccountingContract;
    activationRules?: ActivationRule[];
    activityRules?: ActivityRule[];
    assetHierarchy?: AssetHierarchy;
    dashboards?: PackDashboardDefinition[];
    exportFormats?: PackDefinitionExportFormats[];
    flowRules?: FlowRule[];
    identity?: IdentitySelectors;
    observation?: ObservationContract;
    reconciliations?: SourceReconciliation[];
    retentionRules?: RetentionRule[];
    rollupRules?: RollupRule[];
    transitionRules?: TransitionRule[];
};
/** Pack dimension. */
export type PackDimension = {
    selector: string;
    key: string;
    label: string;
    allowedValuePattern?: string;
    description?: string;
    fallback?: string;
    labelDefinitionKey?: string;
    labelDefinitionUuid?: string;
    labelValueUuids?: string[];
    maxCardinality?: number;
};
/** Pack export formats. */
export type PackDefinitionExportFormats = "csv" | "xlsx" | "html" | "pdf" | "svg" | "png" | "parquet" | "manifest";
/** Pack metric. */
export type PackMetric = {
    calculation: PackMetricCalculation;
    key: string;
    label: string;
    kind: PackMetricKind;
    canonicalUnit?: CanonicalUnit;
    denominatorMetric?: string;
    description?: string;
    distinct?: SelectorDefinition;
    flowResult?: PackMetricFlowResult;
    hierarchyRootKey?: string;
    match?: MatchPredicate[];
    maximumGapSeconds?: number;
    measurementKind?: PackMetricMeasurementKind;
    numeratorMetric?: string;
    numeric?: NumericSelector;
    percentile?: number;
    resetPolicy?: PackMetricResetPolicy;
    rolloverAt?: number;
    seriesKey?: string;
    unit?: string;
};
/** Pack metric calculation. */
export type PackMetricCalculation = "usage_charge" | "marginal_rate" | "projection" | "purchased_vs_used" | "observed_balance" | "projected_balance" | "allocated_recovery" | "correction_count" | "count" | "failure_count" | "flow" | "distinct_count" | "sum" | "average" | "percentile" | "ratio" | "latest" | "minimum" | "maximum" | "firstLastDelta" | "timeWeightedAverage" | "rate" | "integral";
/** Pack metric flow result. */
export type PackMetricFlowResult = "steps" | "starts" | "completions" | "drop_offs" | "completion_rate" | "uncorrelated";
/** Pack metric kind. */
export type PackMetricKind = "count" | "unique_count" | "rate" | "latency" | "percentile" | "failure_ratio" | "freshness_age" | "latest_value" | "probability" | "quantile" | "credible_interval" | "forecast_date" | "value_of_information";
/** Pack metric measurement kind. */
export type PackMetricMeasurementKind = "gauge" | "monotonicCounter" | "intervalIncrement" | "state";
/** Pack metric reset policy. */
export type PackMetricResetPolicy = "as_increment" | "reject" | "rollover";
/** Pack template. */
export type PackTemplate = {
    eventTypes: string[];
    aggregation: PackTemplateAggregation;
    name: string;
    allowedMetrics: string[];
    sourceModes: PackTemplateSourceModes[];
    maxRows: number;
    allowedDimensions?: string[];
    allowedFilters?: FilterDefinition[];
    compositionRules?: string[];
    defaultRange?: string;
    flowRule?: string;
    subjectScope?: SubjectScopeRule;
};
/** Pack template aggregation. */
export type PackTemplateAggregation = "count" | "flow" | "distinct_count" | "sum" | "average" | "percentile" | "ratio";
/** Pack template source modes. */
export type PackTemplateSourceModes = "auto" | "postgres" | "duckdb";
/** Presentation preset selection. */
export type PresentationPresetSelection = {
    presetId: PresentationPresetSelectionPresetId;
    /** One of 1. */
    version: number;
    nonColorEncoding: PresentationPresetSelectionNonColorEncoding;
    summaryTemplateId: PresentationPresetSelectionSummaryTemplateId;
};
/** Presentation preset selection non color encoding. */
export type PresentationPresetSelectionNonColorEncoding = "line_symbol_label" | "signed_bar_label" | "band_boundary_label";
/** Presentation preset selection preset id. */
export type PresentationPresetSelectionPresetId = "forecast_convergence_v1" | "anomaly_reference_v1" | "descriptive_driver_v1" | "uncertainty_reference_v1";
/** Presentation preset selection summary template id. */
export type PresentationPresetSelectionSummaryTemplateId = "forecast_window_evidence" | "anomaly_reference_evidence" | "descriptive_driver_evidence" | "uncertainty_reference_evidence";
/** Privacy erasure response. */
export type PrivacyErasure = {
    requestUuid: string;
    status: string;
    selectorType: string;
    selectorDisplay: string;
    matchedEventCount: number;
    redactedEventCount: number;
    affectedSegmentCount: number;
    archiveRecompactedAt?: string;
    createdAt?: string;
    failedRewriteCount?: number;
    forceRequestedAt?: string;
    latestFailureReason?: string;
    latestRecompactedAt?: string;
    oldestPendingRewriteAt?: string;
    pendingRewriteCount?: number;
    recompactedRewriteCount?: number;
    requestedBy?: string;
    rewriteCount?: number;
    rewritingRewriteCount?: number;
    rewrittenRewriteCount?: number;
    s3PropagationLagSeconds?: number;
    slaDeadlineAt?: string;
    slaState?: string;
    source?: string;
    updatedAt?: string;
};
/** Privacy erasure selector. */
export type PrivacyErasureSelector = {
    /** What value names. */
    type: PrivacyErasureSelectorType;
    /** The UUID to erase. For dataScope, the UUID of the data scope. */
    value?: string;
    /** For eventUuid only: several event UUIDs instead of one value. */
    values?: string[];
};
/** What value names. */
export type PrivacyErasureSelectorType = "eventUuid" | "userUuid" | "anonymousId" | "sessionId" | "dataScope";
/** Privacy rule. */
export type AdminPrivacyRule = {
    fieldPath: string;
    action: string;
    /** Omitted means false. */
    enabled?: boolean;
    truncateLength?: number;
};
/** Private uptime report. */
export type PrivateUptimeReport = {
    reportUuid: string;
    observedAt: string;
    responseMs: number;
    failure?: PrivateUptimeFailure;
    statusCode?: number;
};
/** Private uptime report failure. */
export declare const PRIVATE_UPTIME_FAILURES: {
    readonly dns: "dns";
    readonly connection: "connection";
    readonly tls: "tls";
    readonly timeout: "timeout";
};
/** Private uptime report failure. */
export type PrivateUptimeFailure = (typeof PRIVATE_UPTIME_FAILURES)[keyof typeof PRIVATE_UPTIME_FAILURES];
/** Private uptime work. */
export type PrivateUptimeWork = {
    requestedAt?: string;
};
/** Producer provision request. */
export type ProducerProvisionCreate = {
    companySlug: string;
    producerSlug: string;
    allowedEnvironments?: string[];
    displayName?: string;
    environment?: string;
    scopeTemplate?: ProducerScopeTemplate;
    scopes?: string[];
};
/** Producer provision request scope template. */
export type ProducerScopeTemplate = "events" | "hosting-campaign-render" | "hosting-email-delivery" | "hosting-email-export" | "hosting-panel-read" | "managed-audit" | "managed-audit-event-read" | "managed-audit-reporting-read" | "managed-audit-reporting-subject-insight" | "schemas" | "site-ai-manage" | "site-ai-read" | "site-insights" | "site-insights-attesting" | "site-insights-read" | "site-search-pool";
/** Producer provision response. */
export type ProvisionedProducerCredentials = {
    baseUrl: string;
    tokenUrl: string;
    audience: string;
    companySlug: string;
    producerSlug: string;
    clientId: string;
    /** Secret: never log it. */
    clientSecret: string;
    scopes: string[];
    allowedEnvironments: string[];
    environment?: string;
};
/** Profile value. */
export type ApplicationProfileValue = {
    fieldKey: string;
    value?: string;
};
/** Profile values request. */
export type CurrentAppProfileUpdate = {
    address?: ApplicationProfileAddress;
    values?: ApplicationProfileValue[];
};
/** Project update request forecast method. */
export declare const APP_FORECAST_METHODS: {
    readonly bootstrapQuantile: "bootstrap_quantile";
    readonly bayesianLinearRegression: "bayesian_linear_regression";
    readonly seasonal7Day: "seasonal_7_day";
};
/** Project update request forecast method. */
export type AppForecastMethod = (typeof APP_FORECAST_METHODS)[keyof typeof APP_FORECAST_METHODS];
/** Proof profile. */
export type ProofProfile = {
    key: string;
    templates: string[];
    safeMetadataFields: string[];
    forbiddenFields: string[];
    outputLayout: string;
};
/** Protected domain. */
export type ProtectedDomain = {
    protectedDomainUuid: string;
    /** The protected name, lower case. */
    name: string;
    /** ranking is a most visited site; operator was added by staff. */
    source: ProtectedDomainSource;
    /** Why staff protected it; empty for a ranking name. */
    reason: string;
    createdAt: string;
};
/** Rate tier. */
export type RateTier = {
    lowerBound: number;
    pricePerUnit: number;
    upperBound?: number;
};
/** Reconciliation result. */
export type ReportingReconciliation = {
    tenantKey: string;
    seriesKey: string;
    availability: ReportingReconciliationAvailability;
    status: ReportingReconciliationStatus;
    divergence: ReportingSourceDivergence;
    contributingSources?: ReportingSourceContribution[];
    observedAt?: string;
    selectedSourceKey?: string;
    selectedSourceSeries?: string;
    unit?: CanonicalUnit;
    value?: number;
};
/** Reconciliation result availability. */
export type ReportingReconciliationAvailability = "available" | "unavailable";
/** Reconciliation result status. */
export type ReportingReconciliationStatus = "available" | "stale" | "unavailable";
/** Record. */
export type CompanyDomainRecord = {
    /** Always TXT. */
    type: CompanyDomainRecordType;
    /** The record's full name, such as _custd-challenge.example.com. */
    name: string;
    /** The record's value. */
    value: string;
};
/** Always TXT. */
export type CompanyDomainRecordType = "TXT";
/** Rendered anomaly. */
export type RenderedAnomaly = {
    at: string;
    value: RenderedMetricValue;
    lower: number;
    upper: number;
};
/** Rendered calibration bucket. */
export type RenderedCalibrationBucket = {
    predictedLower: number;
    predictedUpper: number;
    observed: RenderedMetricValue;
};
/** Rendered cohort cell. */
export type RenderedCohortCell = {
    cohort: string;
    window: string;
    population: number;
    value: RenderedMetricValue;
    suppressed?: boolean;
};
/** Rendered distribution bin. */
export type RenderedDistributionBin = {
    lower: number;
    upper: number;
    value: RenderedMetricValue;
};
/** Rendered driver. */
export type RenderedDriver = {
    key: string;
    label: string;
    method: string;
    contribution: RenderedMetricValue;
    rank: number;
};
/** Rendered interval. */
export type RenderedInterval = {
    label: string;
    lower: RenderedMetricValue;
    estimate: RenderedMetricValue;
    upper: RenderedMetricValue;
};
/** Rendered lifecycle stage. */
export type RenderedLifecycleStage = {
    key: string;
    label: string;
    order: number;
    entered: RenderedMetricValue;
    converted: RenderedMetricValue;
    dropOff: RenderedMetricValue;
};
/** Rendered metric value. */
export type RenderedMetricValue = {
    value: number;
    unit: RenderedUnit;
    sampleCount: number;
    dataSufficiency: RenderedMetricValueDataSufficiency;
    complete: boolean;
    currency?: string;
    truncated?: boolean;
    trust?: ReportingTemporalTrust;
};
/** Rendered metric value data sufficiency. */
export type RenderedMetricValueDataSufficiency = "unknown" | "sufficient" | "partial" | "insufficient";
/** Rendered quantile. */
export type RenderedQuantile = {
    quantile: number;
    value: RenderedMetricValue;
};
/** Rendered visual result. */
export type RenderedVisualResult = {
    kind: RenderedVisualResultKind;
    summary: string;
    anomalies?: RenderedAnomaly[];
    calibration?: RenderedCalibrationBucket[];
    cohorts?: RenderedCohortCell[];
    distribution?: RenderedDistributionBin[];
    drivers?: RenderedDriver[];
    intervals?: RenderedInterval[];
    lifecycle?: RenderedLifecycleStage[];
    method?: string;
    quantiles?: RenderedQuantile[];
};
/** Rendered visual result kind. */
export type RenderedVisualResultKind = "lifecycle" | "cohort" | "distribution" | "uncertainty" | "anomaly_driver";
/** Rendered widget bucket. */
export type RenderedWidgetBucket = {
    date: string;
    value: RenderedMetricValue;
    source: string;
    queryDurationMs: number;
    message?: string;
    parquetUriCount?: number;
    secondary?: RenderedMetricValue;
};
/** Rendered widget data. */
export type RenderedWidgetData = {
    buckets: RenderedWidgetBucket[];
    value: RenderedMetricValue;
    queryDurationMs: number;
    snapshotAgeMs: number;
    eventLagP95Ms: number;
    delta?: RenderedMetricValue;
    deltaLabel?: string;
    deltaPercent?: number;
    emailDelivery?: ReportingEmailDelivery;
    labelMetadata?: ReportingLabelMetadata[];
    metadata?: ReportingQueryMetadata;
    parquetUriCount?: number;
    secondaryLabel?: string;
    sources?: ReportingSourceSummary[];
    trust?: RenderedReportingTrust;
    visual?: RenderedVisualResult;
    warnings?: string[];
};
/** Report section definition. */
export type ReportSectionDefinition = {
    key: string;
    title: string;
    layout: ReportSectionDefinitionLayout;
    columnSpan: number;
    narrative?: NarrativeBlock[];
    widgetKeys?: string[];
};
/** Report section definition layout. */
export type ReportSectionDefinitionLayout = "lead" | "grid" | "detail";
/** Reporting next action hint. */
export type ReportingNextActionHint = {
    action: ReportingNextAction;
    /** 1 to 16. */
    maxRetries?: number;
    /** 0 to 3600. */
    pollAfterSeconds?: number;
};
/** Reporting next action hint action. */
export type ReportingNextAction = "none" | "poll" | "retry" | "rotate" | "escalate";
/** Reporting query metadata. */
export type ReportingQueryMetadata = {
    resolvedTemplate: string;
    effectiveMaxRows: number;
    returnedRows: number;
    returnedBuckets: number;
    coveredWindows: number;
    rangeEnd?: string;
    rangeStart?: string;
};
/** Reporting source summary. */
export type ReportingSourceSummary = {
    kind: string;
    count: number;
    completeness: string;
    coverageEnd?: string;
    coverageStart?: string;
};
/** Reporting trust. */
export type RenderedReportingTrust = {
    status: RenderedReportingTrustStatus;
    dataFreshness: RenderedReportingTrustDataFreshness;
    retryability: RenderedReportingTrustRetryability;
    nextAction: ReportingNextActionHint;
    rollupState: string;
    coverage: string;
    captureState: string;
    consentState: string;
    exportState: string;
    contractVersion?: string;
    lastExport?: string;
    partialReason?: string;
    permissionClass?: string;
    queryWarnings?: string[];
    schemaVersion?: string;
    unavailableReason?: string;
};
/** Reporting trust data freshness. */
export type RenderedReportingTrustDataFreshness = "unknown" | "current" | "fresh" | "stale" | "unavailable";
/** Reporting trust retryability. */
export type RenderedReportingTrustRetryability = "none" | "bounded";
/** Reporting trust status. */
export type RenderedReportingTrustStatus = "healthy" | "partial" | "unavailable" | "unknown";
/** Requested filter. */
export type ReportingFilter = {
    /** 1 to 128 characters. */
    dimension: string;
    operator: ReportingFilterOperator;
    /** At most 512 characters. */
    value?: string;
};
/** Requested filter operator. */
export type ReportingFilterOperator = "eq" | "neq" | "in" | "contains";
/** Resource usage event. */
export type ResourceUsageEvent = {
    time: string;
    kind: ResourceUsageEventKind;
    label: string;
};
/** Resource usage event kind. */
export type ResourceUsageEventKind = "deployment" | "restart" | "throttled" | "oomKill";
/** Resource usage limits. */
export type ResourceUsageLimits = {
    cpuCores?: number;
    memoryBytes?: number;
    storageBytes?: number;
};
/** Resource usage live. */
export type ResourceUsageLive = {
    source: ResourceUsageSource;
    state: ResourceUsageState;
    /** Ask again at this time; asking sooner answers the same sample. */
    nextSampleAt: string;
    intervalSeconds: number;
    total: ResourceUsagePart;
    parts: ResourceUsagePart[];
    /** The last few minutes, oldest first, to start a live chart. */
    recent: ResourceUsagePoint[];
    measuredAt?: string;
};
/** Resource usage live source. */
export type ResourceUsageSource = "hosted_app" | "own_system";
/** Resource usage live state. */
export type ResourceUsageState = "measured" | "partial" | "stale" | "unavailable";
/** Resource usage part. */
export type ResourceUsagePart = {
    /** Stable within one system. */
    key: string;
    label: string;
    kind: string;
    state: ResourceUsageState;
    current: ResourceUsagePoint;
    limits: ResourceUsageLimits;
    /** Oldest first; only in a report. */
    history?: ResourceUsagePoint[];
    measuredAt?: string;
};
/** Resource usage point. */
export type ResourceUsagePoint = {
    time: string;
    cpuCores?: number;
    /** The highest CPU inside the step this point covers. */
    cpuPeakCores?: number;
    memoryBytes?: number;
    /** The highest memory inside the step this point covers. */
    memoryPeakBytes?: number;
    networkReceivedBytesPerSec?: number;
    networkSentBytesPerSec?: number;
    storageUsedBytes?: number;
};
/** Resource usage report. */
export type ResourceUsageReport = {
    source: ResourceUsageSource;
    range: ResourceUsageRange;
    start: string;
    end: string;
    stepSeconds: number;
    total: ResourceUsagePart;
    parts: ResourceUsagePart[];
    events: ResourceUsageEvent[];
};
/** Retention rule. */
export type RetentionRule = {
    key: string;
    activationRule: string;
    returnWindowDays: number[];
    returnPredicate: MatchPredicate;
};
/** Rollup dimension. */
export type RollupDimension = {
    slot: number;
    dimension: string;
    selector: string;
    allowedValuePattern?: string;
};
/** Rollup dimension profile. */
export type EventRollupDimensionProfile = {
    dimensions?: EventRollupDimension[];
};
/** Rollup rule. */
export type RollupRule = {
    family: string;
    metric: string;
    sourceEventType: string;
    completenessRequired: boolean;
    dimensions?: RollupDimension[];
    match?: MatchPredicate[];
    templates?: string[];
};
/** Rounding policy. */
export type RoundingPolicy = {
    mode: RoundingMode;
    decimalPlaces: number;
};
/** Rounding policy mode. */
export type RoundingMode = "half_up" | "half_even" | "down" | "up";
/** Search day. */
export type SiteSearchDay = {
    day: string;
    clicks: number;
    impressions: number;
};
/** Search row. */
export type SiteSearchRow = {
    provider: SiteSearchProvider;
    key: string;
    totals: SiteSearchTotals;
    /** Query class; omitted on other dimensions. */
    queryKind?: SiteSearchQueryKind;
};
/** Query class; omitted on other dimensions. */
export type SiteSearchQueryKind = "search" | "url" | "brand_navigational";
/** Search source. */
export type SiteSearchSource = {
    provider: SiteSearchProvider;
    source: string;
    granularity: SiteSearchSourceGranularity;
    /** Days with data inside the window. */
    days: number;
    totals: SiteSearchTotals;
    /** Each imported day's totals, oldest first; Bing's are week buckets. */
    daily: SiteSearchDay[];
    from?: string;
    importedAt?: string;
    /** Totals for the same number of days before the window, if any. */
    previous?: SiteSearchTotals;
    to?: string;
};
/** Search source granularity. */
export type SiteSearchSourceGranularity = "daily" | "weekly";
/** Search totals. */
export type SiteSearchTotals = {
    clicks: number;
    impressions: number;
    ctr: number;
    position?: number;
};
/** Selector definition. */
export type SelectorDefinition = {
    selector: string;
    /** The JSON type the selector reads; empty when the selector is unset. */
    type: SelectorDefinitionType;
};
/** The JSON type the selector reads; empty when the selector is unset. */
export type SelectorDefinitionType = "" | "string" | "integer" | "number";
/** Semantic series. */
export type SemanticSeries = {
    key: string;
    measurementKind: SemanticSeriesMeasurementKind;
    canonicalUnit: CanonicalUnit;
    allowedSourceUnits: CanonicalUnit[];
    expectedCadenceSeconds: number;
    maximumGapSeconds: number;
    sources: SourceSeries[];
    assetKey?: string;
    assetKeys?: string[];
};
/** Semantic series measurement kind. */
export type SemanticSeriesMeasurementKind = "gauge" | "monotonicCounter" | "intervalIncrement" | "state";
/** Site. */
export type AdminSite = {
    siteUuid: string;
    companySlug: string;
    name: string;
    identityMode: AdminSiteIdentityMode;
    environment: string;
    rateLimitPerMinute: number;
    retentionDays: number;
    enabled: boolean;
    captureErrorMessages: boolean;
    sendDefaultPii: boolean;
    managedByCustd: boolean;
    allowedOrigins: string[];
    allowedEnvironments: string[];
    ingestTarget?: AdminSiteIngestTarget;
    linkedAppEnvironmentId?: string;
    linkedAppName?: string;
    linkedEnvironmentName?: string;
};
/** Site ai consent request. */
export type SiteAIConsentRequest = {
    action: "grant";
    termsVersion: string;
} | {
    action: "revoke";
};
/** Site ai consent request action. */
export type SiteAIConsentRequestAction = "grant" | "revoke";
/** Site ai key. */
export type SiteAIKey = {
    uuid: string;
    provider: SiteAIProvider;
    addedAt: string;
    status: SiteAIKeyStatus;
    activeFrom?: string;
    activeUntil?: string;
    /** Why the test call could not finish. Check the key again. */
    checkFailure?: SiteAIKeyCheckFailure;
    /** Why the provider refused the key. Absent when unknown. */
    refusalReason?: SiteAIKeyRefusal;
    /** When the provider refused the key or its balance. */
    refusedAt?: string;
    /** When the key's test call succeeded. */
    verifiedAt?: string;
};
/** Why the test call could not finish. Check the key again. */
export type SiteAIKeyCheckFailure = "provider-unavailable" | "unusable-response" | "key-unreadable";
/** Site ai key provider. */
export type SiteAIProvider = "deepseek" | "openai" | "anthropic" | "google" | "meta";
/** Why the provider refused the key. Absent when unknown. */
export type SiteAIKeyRefusal = "key-rejected" | "access-denied" | "no-credit";
/** Site ai key request. */
export type SiteAIKeyRequest = {
    provider: SiteAIProvider;
    /** Secret: never log it. */
    apiKey: string;
    /** When the key starts to be used. Omit to start when added. */
    activeFrom?: string;
    /** When the key stops being used. Omit for no end. */
    activeUntil?: string;
};
/** Site ai key status. */
export type SiteAIKeyStatus = "checking" | "in-use" | "scheduled" | "standby" | "expired" | "refused" | "unchecked";
/** Site ai settings. */
export type SiteAISettings = {
    aiMode: SiteAIMode;
    monthlyCapUsdMicros: number;
    aiProvider: SiteAIProvider;
    keys: SiteAIKey[];
    acceptedTermsVersion?: string;
    consentAcceptedAt?: string;
    currentTermsVersion?: string;
    /** Set when the tenant must act on its keys. */
    keyAttention?: SiteAIKeyAttention;
    /** This deployment can store and check a customer key. */
    ownKeyAvailable?: boolean;
};
/** Site ai settings ai mode. */
export type SiteAIMode = "off" | "platform" | "own-key";
/** Set when the tenant must act on its keys. */
export type SiteAIKeyAttention = "key-expiring" | "no-usable-key";
/** Site ai settings request. */
export type SiteAISettingsRequest = {
    aiMode: SiteAIMode;
    /** Own-key provider. Omit to keep it; platform mode uses DeepSeek. */
    aiProvider?: SiteAIProvider;
    /** Omitted means 0. */
    monthlyCapUsdMicros?: number;
};
/** Site ai usage row. */
export type SiteAIUsageRow = {
    feature: string;
    provider: string;
    method: string;
    model: string;
    payer: string;
    priceRevision: string;
    attempts: number;
    unsettledAttempts: number;
    unknownCostAttempts: number;
    failedAttempts: number;
    notSentAttempts: number;
    inputTokens: number;
    cachedInputTokens: number;
    outputTokens: number;
    searches: number;
    pages: number;
    audioMilliseconds: number;
    confirmedCostUsdMicros: number;
    estimatedCostUsdMicros: number;
    capAccountedUsdMicros: number;
    samplingProduct?: SiteAIProduct;
    tenantSlug?: string;
};
/** Site ai usage row sampling product. */
export type SiteAIProduct = "hosting" | "custd" | "cb" | "awthy";
/** Site alert destination request. */
export type SiteAlertDestinationRequest = {
    memberUuids?: string[];
};
/** Site heartbeat receipt. */
export type SiteHeartbeatReceipt = {
    report: SiteHeartbeatReport;
    receivedAt: string;
};
/** Site heartbeat report. */
export type SiteHeartbeatReport = {
    scheduledFor: string;
    outcome: SiteHeartbeatOutcome;
};
/** Site heartbeat report outcome. */
export declare const SITE_HEARTBEAT_OUTCOMES: {
    readonly succeeded: "succeeded";
    readonly failed: "failed";
};
/** Site heartbeat report outcome. */
export type SiteHeartbeatOutcome = (typeof SITE_HEARTBEAT_OUTCOMES)[keyof typeof SITE_HEARTBEAT_OUTCOMES];
/** Site identity mode. */
export type AdminSiteIdentityMode = "cookieless" | "extended";
/** Site ingest target. */
export type AdminSiteIngestTarget = {
    scopeUuid: string;
    resourceUuid: string;
    resourceCode?: string;
    scopeCode?: string;
};
/** Site next action. */
export type SiteNextAction = {
    /** See the operation for the kinds; show an unknown kind by its title. */
    kind: string;
    title: string;
    why: string;
    severity: SiteNextActionSeverity;
    /** Pages a finding affects; 0 when the action is about the whole site. */
    affectedCount: number;
    target: SiteNextActionTarget;
    /** Check again can confirm the fix now: Verify now, or a one-page recheck. */
    recheckable: boolean;
    /** The finding's rule, for a finding action. */
    rule?: string;
};
/** Site next action severity. */
export type SiteNextActionSeverity = "high" | "medium" | "low" | "info";
/** Site next action target. */
export type SiteNextActionTarget = {
    /** ownership, uptime, search-settings, audit, finding or page; more may be added. */
    place: string;
    findingUuid?: string;
    pageUrl?: string;
};
/** Site report. */
export type SiteReport = {
    host: string;
    generatedAt: string;
    template: SiteReportTemplate;
    uptime: SiteReportUptime;
    certificate: SiteReportCertificate;
    /** The latest successful Lighthouse run per profile in the last 30 days. */
    speed: SiteReportSpeed[];
    search: SiteReportSearch;
    audit: SiteReportAudit;
    /** The next-actions read's first three; absent if saved earlier. */
    nextActions?: SiteNextAction[];
};
/** Site report audit. */
export type SiteReportAudit = {
    findings: SiteReportFinding[];
    auditedAt?: string;
    summary?: SiteAuditSummary;
};
/** Site report certificate. */
export type SiteReportCertificate = {
    /** The last certificate check failed. */
    problem: boolean;
    issuer?: string;
    validTo?: string;
};
/** Site report finding. */
export type SiteReportFinding = {
    severity: SiteFindingSeverity;
    title: string;
    url: string;
    fix: string;
    firstSeenAt: string;
};
/** Site report search. */
export type SiteReportSearch = {
    days: number;
    /** Google or Bing is connected for this domain. */
    connected: boolean;
    sources: SiteSearchSource[];
    topQueries: SiteSearchRow[];
    topPages: SiteSearchRow[];
    strikingDistance: SiteSearchRow[];
};
/** Site report speed. */
export type SiteReportSpeed = {
    profile: SiteLighthouseProfile;
    observedAt: string;
    scores: SiteLighthouseScores;
    metrics: SiteLighthouseMetrics;
};
/** Site report uptime. */
export type SiteReportUptime = {
    status: SiteUptimeStatus;
    windows: SiteUptimeWindows;
    /** Ninety UTC days, oldest first, ending today. */
    days: SiteUptimeDay[];
    downSince?: string;
    monitoredSince?: string;
    responseMs?: number;
};
/** Site report uptime status. */
export type SiteUptimeStatus = "unknown" | "up" | "failing" | "down" | "paused";
/** Site status component. */
export type SiteStatusComponent = {
    label: string;
    status: SiteStatusComponentStatus;
    lastCheckedAt?: string;
};
/** Site status component status. */
export type SiteStatusComponentStatus = "unknown" | "up" | "failing" | "down" | "paused" | "maintenance";
/** Site status page. */
export type SiteStatusPage = {
    title: string;
    components: SiteStatusComponent[];
    updates: SiteStatusUpdate[];
};
/** Site status update. */
export type SiteStatusUpdate = {
    message: string;
    publishedAt: string;
};
/** Site uptime day. */
export type SiteUptimeDay = {
    /** UTC day, YYYY-MM-DD. */
    date: string;
    checks: number;
    upChecks: number;
    upPercent?: number;
};
/** Site uptime window. */
export type SiteUptimeWindow = {
    checks: number;
    upChecks: number;
    upPercent?: number;
};
/** Site uptime windows. */
export type SiteUptimeWindows = {
    last24h: SiteUptimeWindow;
    last7d: SiteUptimeWindow;
    last30d: SiteUptimeWindow;
};
/** Snapshot label metadata. */
export type ReportingLabelMetadata = {
    definitionUuid: string;
    key: string;
    displayName: string;
    sensitivity: string;
    values: SnapshotLabelValue[];
};
/** Snapshot label value. */
export type SnapshotLabelValue = {
    uuid: string;
    displayName: string;
};
/** Source contribution. */
export type ReportingSourceContribution = {
    sourceKey: string;
    sourceSeriesKey: string;
    availability: ReportingSourceContributionAvailability;
    freshnessSeconds?: number;
    observedAt?: string;
    selected?: boolean;
    stale?: boolean;
    unit?: CanonicalUnit;
    value?: number;
};
/** Source contribution availability. */
export type ReportingSourceContributionAvailability = "available" | "unavailable";
/** Source divergence. */
export type ReportingSourceDivergence = {
    detected: boolean;
    absoluteDifference?: number;
    relativeDifference?: number;
};
/** Source range. */
export type ReportingSourceRange = {
    start: string;
    end: string;
};
/** Source reconciliation. */
export type SourceReconciliation = {
    version: number;
    tenantKey: string;
    seriesKey: string;
    mode: SourceReconciliationMode;
    maxAgeSeconds: number;
    sources: SourceSeries[];
    absoluteTolerance?: number;
    canonicalUnit?: CanonicalUnit;
    relativeTolerance?: number;
};
/** Source reconciliation mode. */
export type SourceReconciliationMode = "priority" | "freshness" | "availability" | "agreement";
/** Source series. */
export type SourceSeries = {
    sourceKey: string;
    sourceSeriesKey: string;
    priority: number;
};
/** Stepped rate schedule. */
export type SteppedRateSchedule = {
    key: string;
    usageMetric: string;
    usageUnit: CanonicalUnit;
    timezone: string;
    billingBoundary: SteppedRateScheduleBillingBoundary;
    effectiveFrom: string;
    currency: string;
    tiers: RateTier[];
    rounding: RoundingPolicy;
    effectiveTo?: string;
};
/** Stepped rate schedule billing boundary. */
export type SteppedRateScheduleBillingBoundary = "calendar_month" | "calendar_day";
/** Storage limit. */
export type StorageLimit = {
    includedStorageBytes: number;
    purchasedStorageBytes: number;
    warnPercent: number;
    hardLimitEnabled: boolean;
};
/** Storage measurement state. */
export type StorageMeasurementState = {
    sourceWatermark: number;
    /** final, or incomplete when some bytes are unknown or not measured yet. */
    completenessState: string;
    calculationVersion: number;
};
/** Subject scope rule. */
export type SubjectScopeRule = {
    required: boolean;
    dimension: string;
};
/** Summary. */
export type SiteAuditSummary = {
    high: number;
    medium: number;
    low: number;
    info: number;
    pagesChecked: number;
    requests: number;
    truncated: boolean;
    /** Why the audit ended early: its own limit, or a busy site. */
    stoppedBy?: SiteAuditSummaryStoppedBy;
};
/** Why the audit ended early: its own limit, or a busy site. */
export type SiteAuditSummaryStoppedBy = "limit" | "site_busy";
/** Temporal trust. */
export type ReportingTemporalTrust = {
    calculationVersion?: string;
    coverageEnd?: string;
    coverageStart?: string;
    freshnessMs?: number;
    reconciliation?: ReportingReconciliation;
    sourceRange?: ReportingSourceRange;
    warnings?: string[];
    windowCoverage?: number;
};
/** Transition rule. */
export type TransitionRule = {
    key: string;
    identity: TransitionRuleIdentity;
    stepSelector: string;
    steps: string[];
    maxDurationMs: number;
    maxEvents: number;
};
/** Transition rule identity. */
export type TransitionRuleIdentity = "subject" | "session" | "correlation";
/** Trust diagnostics. */
export type TrustDiagnostics = {
    safeFields: string[];
    redactionGuard: string[];
};
/**
 * A measured value's unit, as a UCUM code. `W`: watts; `kW`: kilowatts; `Wh`: watt-hours; `kWh`: kilowatt-
 * hours; `V`: volts; `A`: amperes; `L`: litres; `Cel`: degrees Celsius; `By`: bytes; `1`: a plain number with
 * no unit.
 */
export type CanonicalUnit = "W" | "kW" | "Wh" | "kWh" | "V" | "A" | "L" | "Cel" | "By" | "1";
/** Widget definition. */
export type PackWidgetDefinition = {
    key: string;
    title: string;
    kind: PackWidgetDefinitionKind;
    template: string;
    metrics: string[];
    dimensions?: string[];
    presentation?: PresentationPresetSelection;
};
/** Widget definition kind. */
export type PackWidgetDefinitionKind = "stat_tile" | "time_series" | "breakdown_table" | "top_list" | "health_list" | "freshness_panel" | "export_table" | "lifecycle_funnel" | "cohort_retention" | "forecast_fan" | "uncertainty_band" | "probability_tile" | "distribution_histogram" | "voi_ranked_list" | "calibration_panel" | "runway_tile" | "anomaly_timeline" | "driver_breakdown";
/** Dashboard response. */
export type Dashboard = {
    panels: DashboardPanel[];
    uuid: string;
    slug: string;
    title: string;
    description: string;
    folder: string;
    tags: string[];
    visibility: string;
    isBuiltin: boolean;
    defaultRange: string;
    refreshSeconds: number;
    variables: DashboardVariable[];
    version: number;
    createdAt: string;
    updatedAt: string;
    builtinKey?: string;
    createdBy?: string;
    updatedBy?: string;
};
/** Label match. */
export type DashboardLabelMatch = {
    label: string;
    in?: string[];
    prefixes?: string[];
    value?: string;
};
/** Log row. */
export type DashboardLogRow = {
    timestamp: string;
    serviceName: string;
    body: string;
    route?: string;
    severity?: string;
    traceId?: string;
};
/** Panel display config. */
export type DashboardPanelDisplayConfig = {
    critical?: number;
    decimals?: number;
    stacked?: boolean;
    unit?: string;
    warning?: number;
};
/** Panel query config. */
export type DashboardPanelQueryConfig = {
    aggregate?: string;
    contains?: string;
    denominatorAggregate?: string;
    denominatorFilters?: DashboardLabelMatch[];
    denominatorMetric?: string;
    errorsOnly?: boolean;
    filters?: DashboardLabelMatch[];
    groupBy?: string[];
    limit?: number;
    logRate?: boolean;
    metric?: string;
    minDurationMs?: number;
    ratioScale?: number;
    route?: string;
    serviceName?: string;
    severity?: string;
    stepSeconds?: number;
    text?: string;
    topN?: number;
    topNBy?: string;
};
/** Panel query request. */
export type DashboardPanelQueryRequest = {
    from?: string;
    range?: string;
    to?: string;
    variables?: Record<string, string>;
};
/** Panel query response. */
export type DashboardPanelQueryResult = {
    source: string;
    start: string;
    end: string;
    logs?: DashboardLogRow[];
    omittedLines?: number;
    routeHealth?: DashboardRouteHealthRow[];
    series?: DashboardQuerySeries[];
    text?: string;
    traces?: DashboardTraceRow[];
    truncated?: boolean;
    unit?: string;
};
/** Panel response. */
export type DashboardPanel = {
    uuid: string;
    title: string;
    description: string;
    panelKind: string;
    queryConfig: DashboardPanelQueryConfig;
    displayConfig: DashboardPanelDisplayConfig;
    colSpan?: number;
    positionOrder?: number;
    querySource?: string;
    rowSpan?: number;
    sectionTitle?: string;
};
/** Query point. */
export type DashboardQueryPoint = {
    time: string;
    value: number;
};
/** Query series. */
export type DashboardQuerySeries = {
    labels: Record<string, string>;
    points: DashboardQueryPoint[];
    latest?: number;
};
/** Route health row. */
export type DashboardRouteHealthRow = {
    serviceName: string;
    route: string;
    requestCount: number;
    errorCount: number;
    p95DurationMs: number;
    slowSqlCount: number;
    method?: string;
};
/** Trace row. */
export type DashboardTraceRow = {
    traceId: string;
    serviceName: string;
    durationMs: number;
    spanCount: number;
    errorCount: number;
    startTime: string;
    httpRoute?: string;
    statusCode?: number;
};
/** Variable. */
export type DashboardVariable = {
    name: string;
    default?: string;
    label?: string;
    options?: string[];
};
