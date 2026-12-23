<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * UserClient manages a tenant's administrator users, their memberships and roles. A user has a global state and
 * a per-company membership state; a system administrator names the tenant with companySlug.
 */
final class UserClient
{
    use ApiClient;
    use UserClientOperations;
}
