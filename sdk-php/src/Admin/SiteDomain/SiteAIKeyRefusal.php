<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/**
 * SiteAIKeyRefusal names the values of SiteAIKey.refusalReason: why the provider refused a key.
 * It is null when the reason is unknown. A value Custd adds later still decodes as a plain string.
 */
final class SiteAIKeyRefusal
{
    /** The provider does not accept the key. Remove it and add a new key. */
    public const KEY_REJECTED = 'key-rejected';
    /** The key may not use the model. Check its project, permissions or region. */
    public const ACCESS_DENIED = 'access-denied';
    /** The key's account has no credit or reached its spend limit. */
    public const NO_CREDIT = 'no-credit';
}
