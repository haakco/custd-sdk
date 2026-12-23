<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * TenantClient creates, reads and retires tenants and sets their storage limit and data-space entitlement.
 */
final class TenantClient
{
    use ApiClient;
    use TenantClientOperations;
}
