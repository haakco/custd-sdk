"""A deterministic three-way merge for apps that keep user edits over new processing results."""

from typing import Literal, NotRequired, TypedDict

__all__ = [
    "APP_PROCESSING_MODE_AUTO",
    "APP_PROCESSING_MODE_DETERMINISTIC",
    "APP_PROCESSING_MODE_VISION",
    "AppProcessingMode",
    "PROCESSING_MERGE_KEEP_USER_EDITS",
    "PROCESSING_MERGE_MANUAL",
    "PROCESSING_MERGE_PREFER_NEW_RESULT",
    "ProcessingMergeResult",
    "ProcessingMergeStats",
    "ProcessingMergeStrategy",
    "three_way_merge",
]

AppProcessingMode = Literal["deterministic", "auto", "vision"]
APP_PROCESSING_MODE_DETERMINISTIC: AppProcessingMode = "deterministic"
APP_PROCESSING_MODE_AUTO: AppProcessingMode = "auto"
APP_PROCESSING_MODE_VISION: AppProcessingMode = "vision"
ProcessingMergeStrategy = Literal["KEEP_USER_EDITS", "PREFER_NEW_RESULT", "MANUAL"]
PROCESSING_MERGE_KEEP_USER_EDITS: ProcessingMergeStrategy = "KEEP_USER_EDITS"
PROCESSING_MERGE_PREFER_NEW_RESULT: ProcessingMergeStrategy = "PREFER_NEW_RESULT"
PROCESSING_MERGE_MANUAL: ProcessingMergeStrategy = "MANUAL"


class ProcessingMergeStats(TypedDict):
    """Line-level counts from :func:`three_way_merge`."""

    totalLines: int
    unchangedLines: int
    userEditedLines: int
    newResultLines: int
    conflictLines: int


class ProcessingMergeResult(TypedDict):
    """Output of :func:`three_way_merge`."""

    mergedText: str
    hasConflicts: bool
    conflictDetails: NotRequired[str]
    conflictCount: int
    stats: ProcessingMergeStats


def _split_normalized_lines(text: str) -> list[str]:
    normalized = text.replace("\r\n", "\n").replace("\r", "\n")
    if normalized == "":
        return []
    return normalized.split("\n")


def _line_at(lines: list[str], index: int) -> str:
    return lines[index] if index < len(lines) else ""


def _resolve_merged_line(
    line_num: int,
    base_line: str,
    user_line: str,
    new_line: str,
    strategy: ProcessingMergeStrategy,
    stats: ProcessingMergeStats,
) -> tuple[str, str, bool]:
    if base_line == user_line == new_line:
        stats["unchangedLines"] += 1
        return base_line, "", False
    if base_line == user_line:
        stats["newResultLines"] += 1
        return new_line, "", False
    if user_line in (base_line, new_line) or base_line == new_line:
        stats["userEditedLines"] += 1
        return user_line, "", False
    stats["conflictLines"] += 1
    if strategy == PROCESSING_MERGE_PREFER_NEW_RESULT:
        return new_line, f"Line {line_num}: preferred new result", True
    if strategy == PROCESSING_MERGE_MANUAL:
        marker = f"<<<<<<< USER_EDIT\n{user_line}\n=======\n{new_line}\n>>>>>>> NEW_RESULT"
        return marker, f"Line {line_num}: requires manual resolution", True
    return user_line, f"Line {line_num}: kept user edit", True


def three_way_merge(
    base: str,
    user_edited: str,
    new_result: str,
    strategy: ProcessingMergeStrategy = PROCESSING_MERGE_KEEP_USER_EDITS,
) -> ProcessingMergeResult:
    """Perform a deterministic line-by-line three-way merge."""
    base_lines = _split_normalized_lines(base)
    user_lines = _split_normalized_lines(user_edited)
    new_lines = _split_normalized_lines(new_result)
    max_lines = max(len(base_lines), len(user_lines), len(new_lines))
    stats: ProcessingMergeStats = {
        "totalLines": max_lines,
        "unchangedLines": 0,
        "userEditedLines": 0,
        "newResultLines": 0,
        "conflictLines": 0,
    }
    merged_lines: list[str] = []
    conflicts: list[str] = []
    has_conflicts = False

    for index in range(max_lines):
        line, detail, conflicted = _resolve_merged_line(
            index + 1,
            _line_at(base_lines, index),
            _line_at(user_lines, index),
            _line_at(new_lines, index),
            strategy,
            stats,
        )
        merged_lines.append(line)
        if conflicted:
            has_conflicts = True
            if detail:
                conflicts.append(detail)

    result: ProcessingMergeResult = {
        "mergedText": "\n".join(merged_lines),
        "hasConflicts": has_conflicts,
        "conflictCount": stats["conflictLines"],
        "stats": stats,
    }
    if conflicts:
        result["conflictDetails"] = "\n".join(conflicts)
    return result
