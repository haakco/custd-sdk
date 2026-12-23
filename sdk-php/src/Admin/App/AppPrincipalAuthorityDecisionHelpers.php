<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

/** What AppPrincipalAuthorityDecision offers beside its fields. */
trait AppPrincipalAuthorityDecisionHelpers
{
    public const AUTHORIZED = 'authorized';

    public const NOT_MEMBER = 'not_member';

    public const SUSPENDED = 'suspended';

    public const APP_ACCESS_REVOKED = 'app_access_revoked';

    public const UNKNOWN_PRINCIPAL = 'unknown_principal';
}
