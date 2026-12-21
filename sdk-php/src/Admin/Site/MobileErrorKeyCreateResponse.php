<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Site;

use HaakCo\Custd\Fields;

/** Newly minted mobile error key metadata and one-time plaintext key. */
final readonly class MobileErrorKeyCreateResponse
{
    public function __construct(
        public MobileErrorKey $key,
        public string $mobileKey,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            MobileErrorKey::fromPayload(Fields::object($payload, 'key')),
            Fields::string($payload, 'mobileKey'),
        );
    }
}
