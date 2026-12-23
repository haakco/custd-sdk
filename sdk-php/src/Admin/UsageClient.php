<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * UsageClient reads attributed usage for the authenticated tenant through
 * GET /api/v1/admin/usage/me.
 *
 * The system-admin `/usage` and `/usage/export` surfaces are deliberately not
 * exposed here: a tenant client must not depend on system-admin filtering.
 * {@see SystemUsageClient} reads them.
 */
final class UsageClient
{
    use ApiClient;
    use UsageClientOperations;

    /** The row cap the service applies when a request omits a limit. */
    public const DEFAULT_LIMIT = 500;

    /** The most rows the usage endpoint returns in one request. */
    public const MAX_LIMIT = 5000;
}
