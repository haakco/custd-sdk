<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * SchemaActionClient audits, validates, dry-runs, registers and enables a tenant's event schema versions.
 */
final class SchemaActionClient
{
    use ApiClient;
    use SchemaActionClientOperations;
}
