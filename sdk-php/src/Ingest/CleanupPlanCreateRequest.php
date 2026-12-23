<?php

declare(strict_types=1);

namespace HaakCo\Custd\Ingest;

/**
 * CleanupPlanCreateRequest asks for a generated-data cleanup plan. Times are RFC 3339.
 */
final readonly class CleanupPlanCreateRequest
{
    /**
     * @param list<string> $approvedS3Prefixes
     * @param list<CleanupJetStreamSelection> $jetStream
     */
    public function __construct(
        public string $mode,
        public bool $dryRun,
        public bool $execute,
        public array $approvedS3Prefixes,
        public ?string $reason = null,
        public ?string $approvedBy = null,
        public ?string $eventTypeSlug = null,
        public ?string $startedAt = null,
        public ?string $endedAt = null,
        public array $jetStream = [],
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $body = [
            'mode' => $this->mode,
            'dryRun' => $this->dryRun,
            'execute' => $this->execute,
            'approvedS3Prefixes' => $this->approvedS3Prefixes,
        ];
        if ($this->reason !== null) {
            $body['reason'] = $this->reason;
        }
        if ($this->approvedBy !== null) {
            $body['approvedBy'] = $this->approvedBy;
        }
        if ($this->eventTypeSlug !== null) {
            $body['eventTypeSlug'] = $this->eventTypeSlug;
        }
        if ($this->startedAt !== null) {
            $body['startedAt'] = $this->startedAt;
        }
        if ($this->endedAt !== null) {
            $body['endedAt'] = $this->endedAt;
        }
        if ($this->jetStream !== []) {
            $body['jetStream'] = array_map(static fn (CleanupJetStreamSelection $item): array => $item->serialise(), $this->jetStream);
        }

        return $body;
    }
}
