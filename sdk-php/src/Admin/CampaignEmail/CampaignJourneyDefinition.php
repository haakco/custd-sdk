<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

/** A journey's contacts and steps. $goal is the event that ends it as a success. */
final readonly class CampaignJourneyDefinition
{
    /** @param list<CampaignJourneyStep> $steps */
    public function __construct(public CampaignJourneyEntry $entry, public array $steps, public ?string $goal = null)
    {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            CampaignJourneyEntry::fromPayload(Fields::object($payload, 'entry')),
            array_map(CampaignJourneyStep::fromPayload(...), Fields::objects($payload, 'steps')),
            Fields::optionalString($payload, 'goal'),
        );
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $body = [
            'entry' => $this->entry->serialise(),
            'steps' => array_map(static fn (CampaignJourneyStep $step): array => $step->serialise(), $this->steps),
        ];
        if ($this->goal !== null) {
            $body['goal'] = $this->goal;
        }

        return $body;
    }
}
