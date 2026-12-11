<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

/**
 * Which contacts start a journey; see {@see CampaignJourneyEntryKind}. Leave $audienceListId out for the
 * default subscription or a segment.
 */
final readonly class CampaignJourneyEntry
{
    public function __construct(
        public string $kind,
        public ?string $audienceListId = null,
        public ?string $event = null,
        public ?string $segmentId = null,
        public ?int $minScore = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'kind'),
            Fields::optionalString($payload, 'audienceListId'),
            Fields::optionalString($payload, 'event'),
            Fields::optionalString($payload, 'segmentId'),
            Fields::optionalInteger($payload, 'minScore'),
        );
    }

    /** @return array<string, string|int> */
    public function serialise(): array
    {
        return array_filter([
            'kind' => $this->kind,
            'audienceListId' => $this->audienceListId,
            'event' => $this->event,
            'segmentId' => $this->segmentId,
            'minScore' => $this->minScore,
        ], static fn (string|int|null $value): bool => $value !== null);
    }
}
