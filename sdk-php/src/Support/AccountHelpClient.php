<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** AccountHelpClient opens, reads and answers the help tickets the signed-in company has with Custd. */
final class AccountHelpClient
{
    use AccountHelpClientOperations;

    private readonly SupportHttp $http;

    /** @param string|callable():string $token Bearer token, or a provider run per request. */
    public function __construct(string $baseUrl, string|callable $token, ?callable $transport = null)
    {
        $this->http = new SupportHttp($baseUrl, $token, $transport);
    }
}
