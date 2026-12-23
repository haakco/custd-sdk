<?php

declare(strict_types=1);

namespace HaakCo\Custd\Analytics;

use HaakCo\Custd\QueryHttp;

/**
 * Queries this tenant's own events through POST /api/v1/analytics/query.
 *
 * The route reads a tenant's own ingested events, including payloads, behind the
 * dedicated events.read scope. Effective-tenant authority is enforced server-side, so
 * callers never supply a tenant slug.
 */
final class Client
{
    use ClientOperations;

    /** The most label filters the service accepts on one query. */
    public const MAX_LABEL_FILTERS = 4;

    /** The longest inclusive range the service accepts, in days. */
    public const MAX_RANGE_DAYS = 120;

    /** The only bucket granularity the service supports today. */
    public const RANGE_GROUP_BY = "day";

    private readonly QueryHttp $http;

    public function __construct(string $baseUrl, #[\SensitiveParameter] string $token, ?callable $httpClient = null)
    {
        $this->http = new QueryHttp($baseUrl, $token, $httpClient, 'analytics', RequestException::class);
    }
}
