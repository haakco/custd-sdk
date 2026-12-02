<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** The environment's selected repository; repository is null while GitHub is not connected. */
final readonly class SelectedRepository
{
    public function __construct(
        public bool $connected,
        public ?GitHubRepositorySelection $repository = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $repository = Fields::optionalObject($payload, 'repository');

        return new self(
            Fields::boolean($payload, 'connected'),
            $repository === null ? null : GitHubRepositorySelection::fromPayload($repository),
        );
    }
}
