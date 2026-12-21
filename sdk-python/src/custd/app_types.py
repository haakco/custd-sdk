"""Shared typed bodies for measurement, uncertainty model and auth-project hosting routes.

Generated once from Custd's OpenAPI components and kept by hand since; the field names are the
wire names. Closed string sets are Literal aliases; a value a newer server adds still
decodes.
"""

from __future__ import annotations

from typing import Literal, NotRequired, TypedDict

AppItemKind = Literal["measurement_project", "link_collection", "uncertainty_model"]
AppLinkRole = Literal["owner", "share"]
AppModelBoundState = Literal["resolved", "source_missing", "value_missing"]
AppModelForecastField = Literal["completion_days", "deadline_probability", "rate_per_day"]
AppModelInputDistribution = Literal["normal", "lognormal", "uniform"]
AppModelInputShape = Literal["point", "range", "proportion", "samples", "bound"]
AppModelPresentationAxis = Literal["numeric", "temporal"]
AppModelPresentationRole = Literal[
    "observed_progress",
    "previous_snapshots",
    "outer_interval",
    "inner_interval",
    "median",
]
AppModelQuantityKind = Literal["input", "formula"]
AppModelRecommendation = Literal["act", "hold"]
AppModelRunTrigger = Literal["request", "source_changed"]
AppModelSourceKind = Literal["counter_forecast"]
MeasurementForecastMethod = Literal["bootstrap_quantile", "bayesian_linear_regression", "seasonal_7_day"]


class ProjectCompleteRequest(TypedDict):
    completedAt: str


class ProjectEstimateCreateRequest(TypedDict):
    estimatedAt: NotRequired[str]
    highDate: str
    lowDate: str
    note: NotRequired[str]


class ProjectEstimate(TypedDict):
    estimateUuid: str
    estimatedAt: str
    highDate: str
    lowDate: str
    note: str


class ProjectRunCreateRequest(TypedDict):
    name: NotRequired[str]
    projectCode: str
    targetDate: NotRequired[str]


class MeasurementObservationBulkRequest(TypedDict):
    rows: list[MeasurementObservationRow]


class MeasurementObservationBulkResponse(TypedDict):
    accepted: int
    completedTargetUuid: NotRequired[str]
    importId: str
    rejected: int
    results: list[MeasurementObservationResult]


class ProjectEstimateListResponse(TypedDict):
    deliveryTargetDate: NotRequired[str]
    estimates: list[ProjectEstimate]
    latest: NotRequired[ProjectEstimateStatus]


class MeasurementProject(TypedDict):
    createdAt: str
    delivery: MeasurementProjectDelivery
    description: str
    kind: str
    name: str
    projectCode: str
    projectUuid: str
    run: MeasurementProjectRun
    series: NotRequired[list[MeasurementSeriesResponse]]
    status: str
    target: NotRequired[MeasurementTargetResponse]
    updatedAt: str


class ProjectUpdateRequest(TypedDict):
    definitionOfDone: NotRequired[str]
    deliveryTargetDate: NotRequired[str]
    description: NotRequired[str]
    forecastMethod: NotRequired[MeasurementForecastMethod]
    name: NotRequired[str]
    runSimilar: NotRequired[bool]
    status: NotRequired[str]


class MeasurementObservationRow(TypedDict):
    idempotencyKey: NotRequired[str]
    observationUuid: NotRequired[str]
    observedAt: str
    seriesUuid: str
    value: float


class MeasurementObservationResult(TypedDict):
    detail: NotRequired[str]
    observationUuid: NotRequired[str]
    rowIndex: int
    status: NotRequired[int]
    success: bool
    title: NotRequired[str]
    type: NotRequired[str]


class ProjectEstimateStatus(TypedDict):
    ageDays: float
    chanceByDeliveryTarget: NotRequired[float]
    estimate: ProjectEstimate
    movementDays: NotRequired[float]


class MeasurementProjectDelivery(TypedDict):
    completedAt: NotRequired[str]
    definitionOfDone: str
    targetDate: NotRequired[str]


class MeasurementProjectRun(TypedDict):
    forecastMethod: NotRequired[str]
    seriesRootUuid: NotRequired[str]
    similar: bool


class MeasurementSeriesResponse(TypedDict):
    completionDirection: str
    name: str
    seriesCode: str
    seriesUuid: str
    source: str
    unitLabel: NotRequired[str]
    unitSlug: str


class MeasurementTargetResponse(TypedDict):
    completedAt: NotRequired[str]
    name: str
    state: str
    targetCode: str
    targetDate: NotRequired[str]
    targetUuid: str
    targetValue: float


class MeasurementSeriesCreateRequest(TypedDict):
    completionDirection: str
    name: str
    seriesCode: str
    source: str
    unitLabel: NotRequired[str]
    unitSlug: str


class MeasurementTargetCreateRequest(TypedDict):
    name: str
    state: str
    targetCode: str
    targetDate: NotRequired[str]
    targetValue: float


class MeasurementForecastRunResponse(TypedDict):
    counter: NotRequired[MeasurementForecastCounterResult]
    forecastFrom: NotRequired[str]
    forecastRunUuid: str
    generatedAt: str
    inputCount: int
    method: str
    percentiles: dict[str, str]
    projectUuid: str
    provenance: dict[str, str]
    sampleCount: int
    seed: int
    status: str
    warnings: NotRequired[list[MeasurementForecastWarning]]


class MeasurementForecastStoryResponse(TypedDict):
    currentSnapshotUuid: NotRequired[str]
    delivery: MeasurementForecastStoryDelivery
    observations: list[MeasurementForecastStoryObservation]
    prediction: NotRequired[MeasurementPredictionStory]
    presentation: AppModelCompiledPresentation
    projectKind: str
    projectName: str
    projectUuid: str
    provenance: MeasurementForecastStoryProvenance
    snapshots: list[MeasurementForecastStorySnapshot]
    state: str
    target: MeasurementForecastStoryTarget
    truncated: bool
    trust: MeasurementForecastStoryTrust


class MeasurementForecastRunRequest(TypedDict):
    forecastFrom: NotRequired[str]
    method: NotRequired[MeasurementForecastMethod]
    sampleCount: NotRequired[int]
    seed: NotRequired[int]


class MeasurementForecastCounterResult(TypedDict):
    completionInterval: NotRequired[MeasurementForecastInterval]
    deadlineProbability: NotRequired[float]
    detail: MeasurementForecastDetail
    pooledRunCount: int
    rate: NotRequired[MeasurementForecastRate]


class MeasurementForecastWarning(TypedDict):
    code: str
    message: str
    severity: str


class MeasurementForecastStoryDelivery(TypedDict):
    estimates: list[MeasurementForecastStoryEstimate]
    targetDate: NotRequired[str]


class MeasurementForecastStoryObservation(TypedDict):
    observedAt: str
    value: float


class MeasurementPredictionStory(TypedDict):
    contributions: list[MeasurementPredictionContribution]
    current: NotRequired[MeasurementPredictionStoryPoint]
    definitionKey: str
    definitionUuid: str
    displayName: str
    evaluation: NotRequired[MeasurementPredictionStoryEvaluation]
    history: list[MeasurementPredictionStoryPoint]
    outcomes: list[MeasurementPredictionStoryOutcome]
    qualityState: str
    sources: list[MeasurementPredictionSourceHealth]
    state: str


class AppModelCompiledPresentation(TypedDict):
    caption: str
    height: int
    layers: list[AppModelPresentationLayer]
    nonColorEncoding: str
    presetId: str
    references: list[AppModelPresentationReference]
    renderer: str
    summary: str
    supportingTables: NotRequired[list[AppModelPresentationSupportingTable]]
    tableColumns: list[AppModelPresentationTableColumn]
    tableRows: list[AppModelPresentationTableRow]
    version: int
    width: int


class MeasurementForecastStoryProvenance(TypedDict):
    generatedAt: str
    latestEngine: NotRequired[str]
    latestInputHash: NotRequired[str]
    owner: str


class MeasurementForecastStorySnapshot(TypedDict):
    asOfAt: str
    generatedAt: str
    horizonEndAt: NotRequired[str]
    inputCount: int
    inputHash: NotRequired[str]
    intervalState: str
    method: str
    movement: str
    observedValue: NotRequired[float]
    outputProbability: NotRequired[float]
    percentiles: MeasurementForecastStoryPercentiles
    runUuid: str
    sampleCount: int
    status: str
    warnings: NotRequired[list[MeasurementForecastWarning]]


class MeasurementForecastStoryTarget(TypedDict):
    available: bool
    deadline: NotRequired[str]
    label: str
    value: float


class MeasurementForecastStoryTrust(TypedDict):
    evidence: str
    observationCount: int
    snapshotCount: int
    state: str


class MeasurementForecastInterval(TypedDict):
    confidence: float
    lower: str
    upper: str


class MeasurementForecastDetail(TypedDict):
    arrivalHistogram: MeasurementForecastHistogram
    posteriorLines: list[MeasurementForecastLine]


class MeasurementForecastRate(TypedDict):
    perDay: float
    perHour: float
    perMinute: float
    perSecond: float


class MeasurementForecastStoryEstimate(TypedDict):
    estimatedAt: str
    high: str
    low: str
    movementDays: NotRequired[float]
    note: NotRequired[str]
    widthDays: float


class MeasurementPredictionContribution(TypedDict):
    delta: float
    featureKey: str
    featureValue: NotRequired[float]
    movement: str
    value: float


class MeasurementPredictionStoryPoint(TypedDict):
    asOfAt: str
    horizonEndAt: NotRequired[str]
    inputHash: NotRequired[str]
    probability: float
    runUuid: str


class MeasurementPredictionStoryEvaluation(TypedDict):
    brierScore: NotRequired[float]
    calibration: list[MeasurementPredictionCalibrationBucket]
    logLoss: NotRequired[float]
    negativeCount: int
    positiveCount: int
    resolvedRunCount: int
    windowEndAt: str
    windowStartAt: str


class MeasurementPredictionStoryOutcome(TypedDict):
    isLateEvidence: bool
    observedValue: int
    outcomeKind: NotRequired[str]
    resolution: str
    resolvedAt: NotRequired[str]
    runUuid: str


class MeasurementPredictionSourceHealth(TypedDict):
    consecutiveFailures: int
    displayName: str
    lastAttemptAt: NotRequired[str]
    lastSucceededAt: NotRequired[str]
    nextEligibleAt: NotRequired[str]
    sourceKey: str
    status: str


class AppModelPresentationLayer(TypedDict):
    label: str
    points: list[AppModelPresentationPoint]
    role: AppModelPresentationRole
    yKind: AppModelPresentationAxis


class AppModelPresentationReference(TypedDict):
    date: NotRequired[str]
    label: str
    role: str
    value: NotRequired[float]


class AppModelPresentationSupportingTable(TypedDict):
    columns: list[AppModelPresentationTableColumn]
    key: str
    label: str
    rows: list[AppModelPresentationSupportingTableRow]


class AppModelPresentationTableColumn(TypedDict):
    key: str
    label: str


class AppModelPresentationTableRow(TypedDict):
    cells: list[str]
    snapshotUuid: str


class MeasurementForecastStoryPercentiles(TypedDict):
    p10: NotRequired[str]
    p25: NotRequired[str]
    p50: NotRequired[str]
    p75: NotRequired[str]
    p90: NotRequired[str]


class MeasurementForecastHistogram(TypedDict):
    bins: list[MeasurementForecastHistogramBin]
    neverCount: int


class MeasurementForecastLine(TypedDict):
    points: list[MeasurementForecastPoint]


class MeasurementPredictionCalibrationBucket(TypedDict):
    lower: float
    observedRate: NotRequired[float]
    positiveCount: int
    predicted: float
    sampleCount: int
    upper: float


class AppModelPresentationPoint(TypedDict):
    date: NotRequired[str]
    lowerDate: NotRequired[str]
    lowerValue: NotRequired[float]
    selected: NotRequired[bool]
    snapshotUuid: NotRequired[str]
    upperDate: NotRequired[str]
    upperValue: NotRequired[float]
    value: NotRequired[float]
    x: str


class AppModelPresentationSupportingTableRow(TypedDict):
    cells: list[str]
    key: str


class MeasurementForecastHistogramBin(TypedDict):
    count: int
    end: str
    start: str


class MeasurementForecastPoint(TypedDict):
    at: str
    value: float
