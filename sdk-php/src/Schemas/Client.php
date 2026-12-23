<?php

declare(strict_types=1);

namespace HaakCo\Custd\Schemas;

use HaakCo\Custd\Admin\ApiClient;

/**
 * Client registers, reads and retires the tenant's event schemas on the schema registry's
 * /api/v1/schemas routes. The credential names the tenant, so no slug is ever supplied.
 */
final class Client
{
    use ApiClient;
    use ClientOperations;
}
