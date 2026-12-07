<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

/** A journey and its results. $running is false before the first start and while paused. */
final readonly class CampaignJourney
{
    /** @param list<CampaignJourneyEmail> $emails */
    public function __construct(
        public string $uuid,
        public string $name,
        public int $version,
        public bool $running,
        public CampaignJourneyDefinition $definition,
        public CampaignJourneyContacts $contacts,
        public array $emails,
        public ?string $startedAt = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'uuid'),
            Fields::string($payload, 'name'),
            Fields::integer($payload, 'version'),
            Fields::boolean($payload, 'running'),
            CampaignJourneyDefinition::fromPayload(Fields::object($payload, 'definition')),
            CampaignJourneyContacts::fromPayload(Fields::object($payload, 'contacts')),
            array_map(CampaignJourneyEmail::fromPayload(...), Fields::objects($payload, 'emails')),
            Fields::optionalString($payload, 'startedAt'),
        );
    }
}
