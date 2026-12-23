<?php

declare(strict_types=1);

namespace HaakCo\Custd\Storefront;

/** The authority under which a company was opted in to scheduled issuance. */
enum UsageConsentBasis: string
{
    case CompanyMember = 'company_member';
    case Superadmin = 'superadmin';
    case PlatformOperator = 'platform_operator';
}
