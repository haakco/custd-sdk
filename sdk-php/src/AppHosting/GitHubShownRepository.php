<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** One repository an installation showed the company when GitHub was connected. */
final readonly class GitHubShownRepository
{
    public function __construct(
        public string $fullName,
        public int $id,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(Fields::string($payload, 'fullName'), Fields::integer($payload, 'id'));
    }
}
