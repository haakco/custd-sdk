<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/**
 * SiteDNSCheckState names the values of SiteDNSCheck.state.
 * A value Custd adds later still decodes as a plain string.
 */
final class SiteDNSCheckState
{
    public const QUEUED = 'queued';
    public const RUNNING = 'running';
    public const COMPLETED = 'completed';
    public const FAILED = 'failed';
}
