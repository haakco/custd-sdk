<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

final class ProcessingMergeStrategy
{
    public const KEEP_USER_EDITS = 'KEEP_USER_EDITS';
    public const PREFER_NEW_RESULT = 'PREFER_NEW_RESULT';
    public const MANUAL = 'MANUAL';
}
