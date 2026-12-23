<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * DataScopeClient owns parent-owned data-scope management: scopes, resources and
 * explicit principal grants. It is reached through CustdClient::adminDataScopes()
 * and reuses the shared {@see Http} admin transport, so no data-scope-specific
 * transport exists.
 *
 * The routes are addressed by external UUIDs; the immutable scope/resource codes
 * are the selectors event and query traffic use. Client-side checks are
 * shape-only; the server is the authority on what a principal may hold. A
 * system administrator names the tenant with companySlug.
 */
final class DataScopeClient
{
    use ApiClient;
    use DataScopeClientOperations;
}
