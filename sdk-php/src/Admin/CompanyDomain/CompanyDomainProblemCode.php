<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CompanyDomain;

/** The codes an AdminProblemException's problem carries for company domains. */
final class CompanyDomainProblemCode
{
    /** 422: the name is not a full domain name. */
    public const NAME_INVALID = 'company_domain_name_invalid';
    /** 422: the name is a shared ending such as co.za, which nobody owns. */
    public const PUBLIC_SUFFIX = 'company_domain_public_suffix';
    /** 422: the name is one of Custd's own. */
    public const PLATFORM_NAME = 'company_domain_platform_name';
    /** 422: the scope is neither domain nor name. */
    public const SCOPE_INVALID = 'company_domain_scope_invalid';
    /** 404: the company has no such domain. */
    public const NOT_FOUND = 'company_domain_not_found';
}
