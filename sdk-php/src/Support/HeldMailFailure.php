<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Why one held email could not be opened; the code is null when Custd was at fault. */
final readonly class HeldMailFailure
{
    public function __construct(
        public string $inboundUuid,
        public string $message,
        public ?string $code = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'inboundUuid'),
            Fields::string($payload, 'message'),
            Fields::optionalString($payload, 'code'),
        );
    }
}
