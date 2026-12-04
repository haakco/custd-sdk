<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

final readonly class SiteErrorAlertRoute
{
    public function __construct(
        public string $source,
        public int $recipientCount,
        public ?string $channel = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'source'),
            Fields::integer($payload, 'recipientCount'),
            Fields::optionalString($payload, 'channel'),
        );
    }
}
