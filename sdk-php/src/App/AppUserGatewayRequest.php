<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

/** One app-user request to the gateway. */
final readonly class AppUserGatewayRequest
{
    /**
     * @param string $path The path after the prefix, still percent-encoded, for example /team/members.
     * @param array<array-key, mixed> $query
     * @param string $bearerToken The app user's access token, without "Bearer".
     */
    public function __construct(
        public string $method,
        public string $path,
        public array $query = [],
        public string $body = '',
        #[\SensitiveParameter] public string $bearerToken = '',
    ) {
    }

    /**
     * Keeps the token out of var_dump() and print_r().
     *
     * @return array<string, mixed>
     */
    public function __debugInfo(): array
    {
        return ['bearerToken' => '<redacted>'] + get_object_vars($this);
    }
}
