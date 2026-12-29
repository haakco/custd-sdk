<?php

declare(strict_types=1);

namespace HaakCo\Custd\Accounting;

use HaakCo\Custd\Admin\ApiClient;

/**
 * Client for Custd Accounting API (/api/v1/accounting): bank statements, the payments in them, and the invoices they
 * settle. An app that owns invoices sends them, collects approved matches and reports what it recorded.
 */
final class Client
{
    use ApiClient;
    use ClientOperations;
}
