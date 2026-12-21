<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteDomainMove is one active or finished domain migration workflow. */
final readonly class SiteDomainMove
{
    /**
     * @param SiteDomainMoveDirection::* $direction
     * @param SiteDomainMoveState::* $state
     * @param list<DNSExpectation> $expectedRecords
     * @param list<SiteDomainMoveStep> $steps
     * @param list<SiteDomainMoveWarning> $warnings
     * @param list<SiteDomainMoveDiffRecord> $diff
     */
    public function __construct(
        public string $uuid,
        public string $domainUuid,
        public string $direction,
        public string $state,
        public array $expectedRecords,
        public array $steps,
        public array $warnings,
        public int $consecutiveMatches,
        public int $requiredMatches,
        public string $startedAt,
        public string $expiresAt,
        public ?SiteDNSSnapshot $beforeSnapshot = null,
        public ?SiteDNSSnapshot $afterSnapshot = null,
        public array $diff = [],
        public ?string $completedAt = null,
        public ?string $lastCheckedAt = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $before = Fields::optionalObject($payload, 'beforeSnapshot');
        $after = Fields::optionalObject($payload, 'afterSnapshot');

        return new self(
            Fields::string($payload, 'uuid'),
            Fields::string($payload, 'domainUuid'),
            Fields::string($payload, 'direction'),
            Fields::string($payload, 'state'),
            array_map(DNSExpectation::fromPayload(...), Fields::optionalObjects($payload, 'expectedRecords') ?? []),
            array_map(SiteDomainMoveStep::fromPayload(...), Fields::optionalObjects($payload, 'steps') ?? []),
            array_map(SiteDomainMoveWarning::fromPayload(...), Fields::optionalObjects($payload, 'warnings') ?? []),
            Fields::integer($payload, 'consecutiveMatches'),
            Fields::integer($payload, 'requiredMatches'),
            Fields::string($payload, 'startedAt'),
            Fields::string($payload, 'expiresAt'),
            $before === null ? null : SiteDNSSnapshot::fromPayload($before),
            $after === null ? null : SiteDNSSnapshot::fromPayload($after),
            array_map(SiteDomainMoveDiffRecord::fromPayload(...), Fields::optionalObjects($payload, 'diff') ?? []),
            Fields::optionalString($payload, 'completedAt'),
            Fields::optionalString($payload, 'lastCheckedAt'),
        );
    }
}
