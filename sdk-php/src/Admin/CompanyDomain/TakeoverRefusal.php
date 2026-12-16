<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CompanyDomain;

/** Why one holding cannot be taken over now; a null refusal means it can. */
final class TakeoverRefusal
{
    /** The holder's own record for the name is still published. */
    public const RECORD_PUBLISHED = 'record_published';
    /** HaakCo staff proved the holder's domain, so no record says whether it still controls it; staff can release it. */
    public const OPERATOR_PROVEN = 'operator_proven';
    /** DNS could not be read; try again. */
    public const RESOLVER_UNAVAILABLE = 'resolver_unavailable';
}
