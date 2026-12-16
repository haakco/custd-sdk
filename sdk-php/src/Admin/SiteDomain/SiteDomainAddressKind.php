<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/**
 * SiteDomainAddressKind classifies whether a claimed host is a canonical live address or an interim temporary address.
 */
final class SiteDomainAddressKind
{
    public const CANONICAL = 'canonical';
    public const TEMPORARY = 'temporary';
}
