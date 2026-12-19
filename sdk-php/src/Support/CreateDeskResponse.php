<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Response returned after creating a support desk and its default mailbox. */
final readonly class CreateDeskResponse
{
    public function __construct(
        public Desk $desk,
        public Mailbox $defaultMailbox,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Desk::fromPayload(Fields::object($payload, 'desk')),
            Mailbox::fromPayload(Fields::object($payload, 'defaultMailbox')),
        );
    }
}
