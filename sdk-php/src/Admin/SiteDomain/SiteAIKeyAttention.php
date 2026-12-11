<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/**
 * SiteAIKeyAttention names the values of SiteAISettings.keyAttention: the tenant must act on its keys.
 * A value Custd adds later still decodes as a plain string.
 */
final class SiteAIKeyAttention
{
    public const KEY_EXPIRING = 'key-expiring';
    public const NO_USABLE_KEY = 'no-usable-key';
}
