<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

use HaakCo\Custd\Fields;

/**
 * NativeSignInDeclaration is a hosted app's native sign-in declaration for desktop and CLI
 * clients: whether the derived native public client is on, and its custom-scheme callback
 * when the app declares one.
 */
final readonly class NativeSignInDeclaration
{
    public function __construct(
        public bool $enabled,
        public ?string $customScheme = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function toPayload(): array
    {
        $payload = ['enabled' => $this->enabled];
        if ($this->customScheme !== null) {
            $payload['customScheme'] = $this->customScheme;
        }

        return $payload;
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::boolean($payload, 'enabled'),
            Fields::optionalString($payload, 'customScheme'),
        );
    }
}
