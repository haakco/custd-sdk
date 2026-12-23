<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * ImpersonationClient runs sessions in which an operator acts as one of a tenant's users.
 */
final class ImpersonationClient
{
    use ApiClient;
    use ImpersonationClientOperations;
}
