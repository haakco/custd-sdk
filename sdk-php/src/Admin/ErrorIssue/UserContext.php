<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ErrorIssue;

use HaakCo\Custd\Fields;

/** The user context captured with the error. */
final readonly class UserContext
{
    public function __construct(
        public ?string $id = null,
        public ?string $email = null,
        public ?string $ipAddress = null,
        public ?string $username = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::optionalString($payload, 'id'),
            Fields::optionalString($payload, 'email'),
            Fields::optionalString($payload, 'ipAddress'),
            Fields::optionalString($payload, 'username'),
        );
    }
}
