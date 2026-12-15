export const APP_PROCESSING_MODES = {
    deterministic: "deterministic",
    auto: "auto",
    vision: "vision",
};
export const PROCESSING_MERGE_STRATEGIES = {
    keepUserEdits: "KEEP_USER_EDITS",
    preferNewResult: "PREFER_NEW_RESULT",
    manual: "MANUAL",
};
export function appProcessingPath(slug) {
    return `/app-processing/${encodeURIComponent(slug)}`;
}
function splitNormalizedLines(text) {
    const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    if (normalized === "") {
        return [];
    }
    return normalized.split("\n");
}
function lineAt(lines, index) {
    return index < lines.length ? lines[index] : "";
}
function resolveMergedLine(lineNum, baseLine, userLine, newLine, strategy, stats) {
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
export function threeWayMerge(base, userEdited, newResult, strategy = PROCESSING_MERGE_STRATEGIES.keepUserEdits) {
    const baseLines = splitNormalizedLines(base);
    const userLines = splitNormalizedLines(userEdited);
    const newLines = splitNormalizedLines(newResult);
    const maxLines = Math.max(baseLines.length, userLines.length, newLines.length);
    const stats = {
        totalLines: maxLines,
        unchangedLines: 0,
        userEditedLines: 0,
        newResultLines: 0,
        conflictLines: 0,
    };
    const mergedLines = [];
    const conflicts = [];
    let hasConflicts = false;
    for (let i = 0; i < maxLines; i += 1) {
        const resolved = resolveMergedLine(i + 1, lineAt(baseLines, i), lineAt(userLines, i), lineAt(newLines, i), strategy, stats);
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
