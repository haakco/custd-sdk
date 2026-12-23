<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * ManagedAuditClient provisions the tenant's managed audit producer.
 */
final class ManagedAuditClient
{
    use ApiClient;
    use ManagedAuditClientOperations;
}
