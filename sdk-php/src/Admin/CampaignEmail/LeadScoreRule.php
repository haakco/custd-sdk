<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

final readonly class LeadScoreRule
{
    public function __construct(
        public string $uuid,
        public string $name,
        public bool $enabled,
        public LeadScoreTriggerKind $triggerKind,
        public int $points,
        public string $createdAt,
        public string $updatedAt,
        public ?string $eventName = null,
        public ?string $fieldKey = null,
        public ?string $fieldType = null,
        public ?string $textValue = null,
        public ?int $integerValue = null,
        public ?bool $booleanValue = null,
        public ?string $dateValue = null,
        public ?int $maxPerContact = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'uuid'),
            Fields::string($payload, 'name'),
            Fields::boolean($payload, 'enabled'),
            LeadScoreTriggerKind::from(Fields::string($payload, 'triggerKind')),
            Fields::integer($payload, 'points'),
            Fields::string($payload, 'createdAt'),
            Fields::string($payload, 'updatedAt'),
            Fields::optionalString($payload, 'eventName'),
            Fields::optionalString($payload, 'fieldKey'),
            Fields::optionalString($payload, 'fieldType'),
            Fields::optionalString($payload, 'textValue'),
            Fields::optionalInteger($payload, 'integerValue'),
            Fields::optionalBoolean($payload, 'booleanValue'),
            Fields::optionalString($payload, 'dateValue'),
            Fields::optionalInteger($payload, 'maxPerContact'),
        );
    }
}
