<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

/** A card touching a person the owner confirmed is counted in conflicts and changes nothing. */
final readonly class AppMessageAddressBookResponse
{
    public function __construct(
        public int $created,
        public int $updated,
        public int $merged,
        public int $conflicts,
        public int $linkedSenders,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'created'),
            Fields::integer($payload, 'updated'),
            Fields::integer($payload, 'merged'),
            Fields::integer($payload, 'conflicts'),
            Fields::integer($payload, 'linkedSenders'),
        );
    }
}
