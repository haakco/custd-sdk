<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/**
 * SiteAIKeyStatus names the values of SiteAIKey.status: what one own key is doing now.
 * A value Custd adds later still decodes as a plain string.
 */
final class SiteAIKeyStatus
{
    public const CHECKING = 'checking';
    public const IN_USE = 'in-use';
    public const SCHEDULED = 'scheduled';
    public const STANDBY = 'standby';
    public const EXPIRED = 'expired';
    public const REFUSED = 'refused';
    public const UNCHECKED = 'unchecked';
}
