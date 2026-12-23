<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * What a client that sends the bearer token needs: its constructor and transport.
 *
 * @internal
 */
trait ApiClient
{
    private readonly ApiHttp $http;

    /** @param string|callable():string $token Bearer token, or a provider run per request. */
    public function __construct(string $baseUrl, string|callable $token, ?callable $transport = null)
    {
        $this->http = new ApiHttp($baseUrl, $token, $transport);
    }
}
