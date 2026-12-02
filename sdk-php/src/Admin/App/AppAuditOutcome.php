<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

/**
 * AppAuditOutcome names the values of AppAuditEvent.outcome. An app records what finished.
 */
final class AppAuditOutcome
{
    public const SUCCESS = 'success';
    public const FAILURE = 'failure';
    public const DENIED = 'denied';
}
