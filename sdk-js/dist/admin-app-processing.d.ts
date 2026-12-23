export declare const PROCESSING_MERGE_STRATEGIES: {
    readonly keepUserEdits: "KEEP_USER_EDITS";
    readonly preferNewResult: "PREFER_NEW_RESULT";
    readonly manual: "MANUAL";
};
export type ProcessingMergeStrategy = (typeof PROCESSING_MERGE_STRATEGIES)[keyof typeof PROCESSING_MERGE_STRATEGIES];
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
export declare function threeWayMerge(base: string, userEdited: string, newResult: string, strategy?: ProcessingMergeStrategy): ProcessingMergeResult;
