<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ErrorIssue;

/** Lifecycle states reported for error issue exports. */
final class ErrorIssueExportStatus
{
    public const PENDING = 'pending';
    public const COMPLETED = 'completed';
    public const FAILED = 'failed';

    private function __construct()
    {
    }
}
