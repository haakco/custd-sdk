export const APP_PROCESSING_MODES = {
  deterministic: "deterministic",
  auto: "auto",
  vision: "vision",
} as const;

export type AppProcessingMode = (typeof APP_PROCESSING_MODES)[keyof typeof APP_PROCESSING_MODES];

export const PROCESSING_MERGE_STRATEGIES = {
  keepUserEdits: "KEEP_USER_EDITS",
  preferNewResult: "PREFER_NEW_RESULT",
  manual: "MANUAL",
} as const;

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

export function appProcessingPath(slug: string): string {
  return `/app-processing/${encodeURIComponent(slug)}`;
}

function splitNormalizedLines(text: string): string[] {
  const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (normalized === "") {
    return [];
  }
  return normalized.split("\n");
}

function lineAt(lines: string[], index: number): string {
  return index < lines.length ? lines[index] : "";
}

function resolveMergedLine(
  lineNum: number,
  baseLine: string,
  userLine: string,
  newLine: string,
  strategy: ProcessingMergeStrategy,
  stats: ProcessingMergeStats,
): { line: string; detail: string; conflicted: boolean } {
  if (baseLine === userLine && userLine === newLine) {
    stats.unchangedLines += 1;
    return { line: baseLine, detail: "", conflicted: false };
  }
  if (baseLine === userLine) {
    stats.newResultLines += 1;
    return { line: newLine, detail: "", conflicted: false };
  }
  if (baseLine === newLine || userLine === newLine) {
    stats.userEditedLines += 1;
    return { line: userLine, detail: "", conflicted: false };
  }
  stats.conflictLines += 1;
  switch (strategy) {
    case PROCESSING_MERGE_STRATEGIES.preferNewResult:
      return { line: newLine, detail: `Line ${lineNum}: preferred new result`, conflicted: true };
    case PROCESSING_MERGE_STRATEGIES.manual:
      return {
        line: `<<<<<<< USER_EDIT\n${userLine}\n=======\n${newLine}\n>>>>>>> NEW_RESULT`,
        detail: `Line ${lineNum}: requires manual resolution`,
        conflicted: true,
      };
    default:
      return { line: userLine, detail: `Line ${lineNum}: kept user edit`, conflicted: true };
  }
}

export function threeWayMerge(
  base: string,
  userEdited: string,
  newResult: string,
  strategy: ProcessingMergeStrategy = PROCESSING_MERGE_STRATEGIES.keepUserEdits,
): ProcessingMergeResult {
  const baseLines = splitNormalizedLines(base);
  const userLines = splitNormalizedLines(userEdited);
  const newLines = splitNormalizedLines(newResult);
  const maxLines = Math.max(baseLines.length, userLines.length, newLines.length);
  const stats: ProcessingMergeStats = {
    totalLines: maxLines,
    unchangedLines: 0,
    userEditedLines: 0,
    newResultLines: 0,
    conflictLines: 0,
  };
  const mergedLines: string[] = [];
  const conflicts: string[] = [];
  let hasConflicts = false;

  for (let i = 0; i < maxLines; i += 1) {
    const resolved = resolveMergedLine(
      i + 1,
      lineAt(baseLines, i),
      lineAt(userLines, i),
      lineAt(newLines, i),
      strategy,
      stats,
    );
    mergedLines.push(resolved.line);
    if (resolved.conflicted) {
      hasConflicts = true;
      if (resolved.detail !== "") {
        conflicts.push(resolved.detail);
      }
    }
  }

  return {
    mergedText: mergedLines.join("\n"),
    hasConflicts,
    ...(conflicts.length > 0 ? { conflictDetails: conflicts.join("\n") } : {}),
    conflictCount: stats.conflictLines,
    stats,
  };
}
