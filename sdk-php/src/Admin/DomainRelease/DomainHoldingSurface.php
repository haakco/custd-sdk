<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\DomainRelease;

/** Where a company holds a name. */
final class DomainHoldingSurface
{
    public const APP = 'app';
    public const SIGN_IN = 'sign_in';
    public const REPLY_EMAIL = 'reply_email';
    public const COMPANY_DOMAIN = 'company_domain';
}
