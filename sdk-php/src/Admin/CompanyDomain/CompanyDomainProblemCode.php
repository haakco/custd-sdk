<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CompanyDomain;

/**
 * The codes an AdminProblemException's problem carries for company domains. A takeover whose DNS could not be
 * read answers 503 DomainReleaseProblemCode::ROUTE_UNKNOWN; retry.
 */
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
    /** 409: a takeover found the company's own record missing from DNS now; nothing was taken. */
    public const PROOF_MISSING = 'domain_proof_missing';
    /** 409: another company holds names under the domain and none can be taken now. */
    public const TAKEOVER_REFUSED = 'domain_takeover_refused';
}
