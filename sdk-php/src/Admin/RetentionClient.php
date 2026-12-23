<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * RetentionClient owns per-tenant retention policies. Effective-tenant authority is enforced server-side;
 * wrong-tenant requests return 404. Preview and apply estimates are server-issued: surface them verbatim and never
 * round or re-derive the per-store counts.
 */
final class RetentionClient
{
    use ApiClient;
    use RetentionClientOperations;
}
