<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Site;

use HaakCo\Custd\Fields;

/** A server error Site's new write key; synced says the app's server already received it. */
final readonly class ServerErrorSiteKeyResponse
{
    public function __construct(
        public string $writeKey,
        public bool $synced,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'writeKey'),
            Fields::boolean($payload, 'synced'),
        );
    }
}
