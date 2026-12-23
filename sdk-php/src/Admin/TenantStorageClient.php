<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * TenantStorageClient registers, reads and revokes the tenant's storage locations. Custd generates a location's
 * routing, identity, prefix and write state, so create() sends an empty body. The tenant comes from the
 * credential.
 */
final class TenantStorageClient
{
    use ApiClient;
    use TenantStorageClientOperations;
}
