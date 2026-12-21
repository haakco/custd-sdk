<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Site;

use HaakCo\Custd\Fields;

/** Result of rotating a mobile error key: replacement metadata, one-time plaintext key, and updated prior key. */
final readonly class MobileErrorKeyRotateResponse
{
    public function __construct(
        public MobileErrorKey $key,
        public string $mobileKey,
        public MobileErrorKey $previousKey,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            MobileErrorKey::fromPayload(Fields::object($payload, 'key')),
            Fields::string($payload, 'mobileKey'),
            MobileErrorKey::fromPayload(Fields::object($payload, 'previousKey')),
        );
    }
}
