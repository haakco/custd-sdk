<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/**
 * The app's one state with its reason, and what is declared, applied and deployed. state is provisioning, applying,
 * ready, failed, removing or removed. removal is the removal's receipt once Hosting has accepted it.
 */
final readonly class Status
{
    public function __construct(
        public string $state,
        public int $declaredRevision,
        public int $appliedRevision,
        public int $attempts,
        public bool $deployPending,
        public bool $removalRequested,
        public bool $running,
        public ?string $reasonCode = null,
        public ?string $reasonDetail = null,
        public ?string $sourceCommitSha = null,
        public ?string $observedAt = null,
        public ?string $nextAttemptAt = null,
        public ?RemovalReceipt $removal = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $removal = Fields::optionalObject($payload, 'removal');

        return new self(
            Fields::string($payload, 'state'),
            Fields::integer($payload, 'declaredRevision'),
            Fields::integer($payload, 'appliedRevision'),
            Fields::integer($payload, 'attempts'),
            Fields::boolean($payload, 'deployPending'),
            Fields::boolean($payload, 'removalRequested'),
            Fields::boolean($payload, 'running'),
            Fields::optionalString($payload, 'reasonCode'),
            Fields::optionalString($payload, 'reasonDetail'),
            Fields::optionalString($payload, 'sourceCommitSha'),
            Fields::optionalString($payload, 'observedAt'),
            Fields::optionalString($payload, 'nextAttemptAt'),
            $removal === null ? null : RemovalReceipt::fromPayload($removal),
        );
    }
}
