<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/**
 * SiteAIKeyCheckFailure names the values of SiteAIKey.checkFailure: why an unchecked key's check
 * could not finish. A value Custd adds later still decodes as a plain string.
 */
final class SiteAIKeyCheckFailure
{
    public const PROVIDER_UNAVAILABLE = 'provider-unavailable';
    public const UNUSABLE_RESPONSE = 'unusable-response';
    public const KEY_UNREADABLE = 'key-unreadable';
}
