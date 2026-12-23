<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Site;

use HaakCo\Custd\Fields;

final readonly class ServerErrorSite
{
    public function __construct(
        public bool $created,
        public Site $site,
        public ?string $writeKey = null,
        public bool $synced = false,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::boolean($payload, 'created'),
            Site::fromPayload(Fields::object($payload, 'site')),
            Fields::optionalString($payload, 'writeKey'),
            Fields::boolean($payload, 'synced'),
        );
    }
}
