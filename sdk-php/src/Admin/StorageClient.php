<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * StorageClient reads attributed storage usage and keeps a tenant's storage alert rules.
 */
final class StorageClient
{
    use ApiClient;
    use StorageClientOperations;
}
