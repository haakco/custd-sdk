<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

final readonly class AppMessageChatSources
{
    /** @param list<AppMessageSourceCoverage> $observed */
    public function __construct(
        public string $primarySource,
        public string $bestSource,
        public int $behindBestSource,
        public array $observed,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'primarySource'),
            Fields::string($payload, 'bestSource'),
            Fields::integer($payload, 'behindBestSource'),
            array_map(AppMessageSourceCoverage::fromPayload(...), Fields::objects($payload, 'observed')),
        );
    }
}
