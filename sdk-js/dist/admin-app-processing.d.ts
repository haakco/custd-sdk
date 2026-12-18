export declare const APP_PROCESSING_MODES: {
    readonly deterministic: "deterministic";
    readonly auto: "auto";
    readonly vision: "vision";
};
export type AppProcessingMode = (typeof APP_PROCESSING_MODES)[keyof typeof APP_PROCESSING_MODES];
export declare const PROCESSING_MERGE_STRATEGIES: {
    readonly keepUserEdits: "KEEP_USER_EDITS";
    readonly preferNewResult: "PREFER_NEW_RESULT";
    readonly manual: "MANUAL";
};
export type ProcessingMergeStrategy = (typeof PROCESSING_MERGE_STRATEGIES)[keyof typeof PROCESSING_MERGE_STRATEGIES];
export type AppProcessingCreateJobRequest = {
    fileId: string;
    organisationId: string;
    mode?: AppProcessingMode;
    pipelineVersion?: string;
    promptVersion?: string;
    modelKey?: string;
};
export type AppProcessingJob = {
    jobId: string;
    appSlug: string;
    status: string;
    companyId: string;
    projectId: string;
    environmentId: string;
    organisationId: string;
    fileId: string;
    versionId?: string;
    sha256Hex?: string;
    detectedContentType?: string;
    mode: string;
    pipelineVersion: string;
    promptVersion: string;
    modelKey?: string;
    tierUsed?: string;
    engineUsed?: string;
    modelUsed?: string;
    fallbackReason?: string;
    configSummary?: unknown;
    classificationCategory?: string;
    classificationConfidence?: number;
    classificationStatus?: string;
    classificationReason?: string;
    attemptCount: number;
    inputTokens: number;
    outputTokens: number;
    costMicrosUsd: number;
    billingStatus: string;
    confidence?: number;
    extractedText?: string;
    extractedMetadata?: unknown;
    resultArtifactFileIds: string[];
    errorCode?: string;
    errorMessage?: string;
    createdAt: string;
    updatedAt: string;
    completedAt?: string;
};
export type AppProcessingJobList = {
    jobs: AppProcessingJob[];
};
export type AppProcessingStatus = {
    status: string;
    appSlug: string;
    workerCount: number;
};
export type AppProcessingDocumentCategory = {
    slug: string;
    label: string;
    description?: string;
};
export type AppProcessingConfig = {
    appSlug: string;
    visionOptedIn: boolean;
    preferredProvider?: string;
    preferredModel?: string;
    monthlyCapMicrosUsd: number;
    platformMaxCapMicrosUsd: number;
    categories: AppProcessingDocumentCategory[];
    currentMonthSpendMicrosUsd: number;
};
export type UpdateAppProcessingConfigRequest = {
    visionOptedIn: boolean;
    preferredProvider?: string;
    preferredModel?: string;
    monthlyCapMicrosUsd: number;
    categories: AppProcessingDocumentCategory[];
};
export type AppProcessingUsage = {
    monthKey: string;
    spendMicrosUsd: number;
    capMicrosUsd: number;
    platformMaxCapMicrosUsd: number;
    fallbackJobsCount: number;
    visionJobsCount: number;
};
export type AppProcessingUsageQuery = {
    month?: string;
    organisationId?: string;
};
export type AppProcessingMergeCandidatesRequest = {
    organisationId: string;
    sourceResultUuids: string[];
    textCandidateId?: string;
    descriptionCandidateId?: string;
    textOverride?: string;
    descriptionOverride?: string;
};
export type ProcessingMergeStats = {
    totalLines: number;
    unchangedLines: number;
    userEditedLines: number;
    newResultLines: number;
    conflictLines: number;
};
export type ProcessingMergeResult = {
    mergedText: string;
    hasConflicts: boolean;
    conflictDetails?: string;
    conflictCount: number;
    stats: ProcessingMergeStats;
};
export declare function appProcessingPath(slug: string): string;
export declare function threeWayMerge(base: string, userEdited: string, newResult: string, strategy?: ProcessingMergeStrategy): ProcessingMergeResult;
