<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\DomainRelease;

/** The codes an AdminProblemException's problem carries for a domain release. */
final class DomainReleaseProblemCode
{
    /** 409: the name's DNS still sends traffic, mail or sign-ins here; nothing was released. */
    public const IN_USE = 'domain_in_use';
    /** 503: the name's DNS could not be read; nothing was released. */
    public const ROUTE_UNKNOWN = 'domain_route_unknown';
    /** 404: the company holds no part of the name. */
    public const NOT_HELD = 'domain_not_held';
    /** 400: a release needs a reason. */
    public const REASON_REQUIRED = 'domain_release_reason_required';
    /** 503: a surface could not say who holds the name; retry. */
    public const HOLDERS_UNAVAILABLE = 'domain_holders_unavailable';
    /** 503: a surface could not release its holding; retry to finish the release. */
    public const RELEASE_UNAVAILABLE = 'domain_release_unavailable';
}
