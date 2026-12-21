<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Site;

use HaakCo\Custd\Fields;

/** Site mobile error intake kill-switch state and all mobile error key metadata. */
final readonly class MobileErrorKeyListResponse
{
    /** @param list<MobileErrorKey> $keys */
    public function __construct(
        public bool $mobileErrorIntakeEnabled,
        public array $keys,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::boolean($payload, 'mobileErrorIntakeEnabled'),
            array_map(MobileErrorKey::fromPayload(...), Fields::objects($payload, 'keys')),
        );
    }
}
