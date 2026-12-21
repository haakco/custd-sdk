<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Site;

use HaakCo\Custd\Fields;

final readonly class AppLinkCandidate
{
    public function __construct(
        public string $appName,
        public string $appSlug,
        public string $environmentId,
        public string $environmentName,
        public string $environmentSlug,
        public string $reason,
        public int $score,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'appName'),
            Fields::string($payload, 'appSlug'),
            Fields::string($payload, 'environmentId'),
            Fields::string($payload, 'environmentName'),
            Fields::string($payload, 'environmentSlug'),
            Fields::string($payload, 'reason'),
            Fields::integer($payload, 'score'),
        );
    }
}
