<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ProtectedDomain;

/** The codes an AdminProblemException's problem carries for protected names. */
final class ProtectedDomainProblemCode
{
    /** 404: staff do not protect the name, so a removal is already done. */
    public const NOT_FOUND = 'protected_domain_not_found';
    /** 409: only the ranking protects the name, so staff cannot remove it. */
    public const RANKING = 'protected_domain_ranking';
    /** 422: the name cannot be protected. */
    public const NAME_INVALID = 'protected_domain_name_invalid';
    /** 404: the exception does not exist or was withdrawn. */
    public const EXCEPTION_NOT_FOUND = 'protected_domain_exception_not_found';
    /** 422 on a customer surface: the domain is protected. */
    public const DOMAIN_PROTECTED = 'domain_protected';
    /** 503 on a customer surface: the domain could not be checked. */
    public const CHECK_UNAVAILABLE = 'domain_check_unavailable';
}
