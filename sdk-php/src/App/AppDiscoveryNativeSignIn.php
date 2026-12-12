<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

/**
 * AppDiscoveryNativeSignIn is a hosted app's native sign-in registration: the second public client
 * desktop and CLI clients sign in with. Present only when the app declared native sign-in.
 */
final readonly class AppDiscoveryNativeSignIn
{
    /** @param list<string> $redirectUris */
    public function __construct(
        public string $issuer,
        public string $authorizationEndpoint,
        public string $tokenEndpoint,
        public string $endSessionEndpoint,
        public string $deviceEndpoint,
        public string $clientId,
        public string $audience,
        public array $redirectUris,
        public ?string $customScheme = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'issuer'),
            Fields::string($payload, 'authorizationEndpoint'),
            Fields::string($payload, 'tokenEndpoint'),
            Fields::string($payload, 'endSessionEndpoint'),
            Fields::string($payload, 'deviceEndpoint'),
            Fields::string($payload, 'clientId'),
            Fields::string($payload, 'audience'),
            Fields::strings($payload, 'redirectUris'),
            Fields::optionalString($payload, 'customScheme'),
        );
    }
}
