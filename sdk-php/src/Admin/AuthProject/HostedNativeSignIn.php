<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

use HaakCo\Custd\Fields;

/**
 * HostedNativeSignIn is the derived native public client of a hosted app: the second public
 * client desktop and CLI clients sign in with, present only when the app declared native sign-in.
 */
final readonly class HostedNativeSignIn
{
    /** @param list<string> $redirectUris */
    public function __construct(
        public string $audience,
        public string $clientId,
        public array $redirectUris,
        public ?string $customScheme = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'audience'),
            Fields::string($payload, 'clientId'),
            Fields::strings($payload, 'redirectUris'),
            Fields::optionalString($payload, 'customScheme'),
        );
    }
}
