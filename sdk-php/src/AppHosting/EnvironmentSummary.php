<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** One project environment's app in the company list: its state and revisions. */
final readonly class EnvironmentSummary
{
    public function __construct(
        public string $projectEnvironmentUuid,
        public string $state,
        public int $declaredRevision,
        public int $appliedRevision,
        public bool $deployPending,
        public bool $removalRequested,
        public bool $running,
        public ?string $reasonCode = null,
        public ?string $observedAt = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'projectEnvironmentUuid'),
            Fields::string($payload, 'state'),
            Fields::integer($payload, 'declaredRevision'),
            Fields::integer($payload, 'appliedRevision'),
            Fields::boolean($payload, 'deployPending'),
            Fields::boolean($payload, 'removalRequested'),
            Fields::boolean($payload, 'running'),
            Fields::optionalString($payload, 'reasonCode'),
            Fields::optionalString($payload, 'observedAt'),
        );
    }
}
