<?php

declare(strict_types=1);

namespace HaakCo\Custd\Parsers;

use HaakCo\Custd\Admin\ApiClient;
use HaakCo\Custd\Admin\Http;

/**
 * Client owns the tenant parser routes served by the schema registry: the
 * built-in preset catalog, tenant-owned parser CRUD, and the bounded dry-run
 * preview.
 *
 * The routes are authenticated by the caller's tenant credential, so no tenant
 * slug is ever supplied. Every method returns a named typed DTO, never a bare
 * array. The shared {@see Http} owner performs the request, so no parser-specific
 * transport exists.
 */
final class Client
{
    use ApiClient;
    use ClientOperations;
}
