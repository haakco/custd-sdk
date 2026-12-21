<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ErrorIssue;

/** Output formats accepted by error issue exports. */
final class ErrorIssueExportFormat
{
    public const JSON = 'json';
    public const CSV = 'csv';

    private function __construct()
    {
    }
}
