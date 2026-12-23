<?php

declare(strict_types=1);

namespace HaakCo\Custd\Storefront;

use HaakCo\Custd\Admin\ApiClient;

/** Buyer and seller operations on a credential-scoped storefront. */
final class Client
{
    use ApiClient;
    use ClientOperations;
}
