<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

final class ThreeWayMerge
{
    public static function merge(
        string $base,
        string $userEdited,
        string $newResult,
        string $strategy = ProcessingMergeStrategy::KEEP_USER_EDITS,
    ): ProcessingMergeResult {
        $baseLines = self::splitNormalizedLines($base);
        $userLines = self::splitNormalizedLines($userEdited);
        $newLines = self::splitNormalizedLines($newResult);
        $maxLines = max(count($baseLines), count($userLines), count($newLines));

        $unchanged = 0;
        $userEditedCount = 0;
        $newResultCount = 0;
        $conflictCount = 0;
        $mergedLines = [];
        $conflicts = [];

        for ($i = 0; $i < $maxLines; $i++) {
            $baseLine = $baseLines[$i] ?? '';
            $userLine = $userLines[$i] ?? '';
            $newLine = $newLines[$i] ?? '';

            if ($baseLine === $userLine && $userLine === $newLine) {
                $unchanged++;
                $mergedLines[] = $baseLine;
                continue;
            }
            if ($baseLine === $userLine) {
                $newResultCount++;
                $mergedLines[] = $newLine;
                continue;
            }
            if ($baseLine === $newLine || $userLine === $newLine) {
                $userEditedCount++;
                $mergedLines[] = $userLine;
                continue;
            }

            $conflictCount++;
            $lineNum = $i + 1;
            if ($strategy === ProcessingMergeStrategy::PREFER_NEW_RESULT) {
                $mergedLines[] = $newLine;
                $conflicts[] = "Line {$lineNum}: preferred new result";
            } elseif ($strategy === ProcessingMergeStrategy::MANUAL) {
                $mergedLines[] = "<<<<<<< USER_EDIT\n{$userLine}\n=======\n{$newLine}\n>>>>>>> NEW_RESULT";
                $conflicts[] = "Line {$lineNum}: requires manual resolution";
            } else {
                $mergedLines[] = $userLine;
                $conflicts[] = "Line {$lineNum}: kept user edit";
            }
        }

        return new ProcessingMergeResult(
            implode("\n", $mergedLines),
            $conflictCount > 0,
            $conflictCount,
            new ProcessingMergeStats($maxLines, $unchanged, $userEditedCount, $newResultCount, $conflictCount),
            $conflicts === [] ? null : implode("\n", $conflicts),
        );
    }

    /** @return list<string> */
    private static function splitNormalizedLines(string $text): array
    {
        $normalized = str_replace(["\r\n", "\r"], "\n", $text);

        return $normalized === '' ? [] : explode("\n", $normalized);
    }
}
