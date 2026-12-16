<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ProtectedDomain;

/** Where a company uses a held name. */
final class ProtectedDomainSurface
{
    public const SITE = 'site';
    public const SIGN_IN = 'sign_in';
    public const REPLY_EMAIL = 'reply_email';
    public const APP = 'app';
}
