<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * PrivacyErasureClient owns per-tenant subject erasure requests. Erasures are forward-only: there is no cancel or
 * retry surface because the server contract has none. force is the bounded operator action. A system
 * administrator names the tenant with companySlug.
 */
final class PrivacyErasureClient
{
    use ApiClient;
    use PrivacyErasureClientOperations;
}
