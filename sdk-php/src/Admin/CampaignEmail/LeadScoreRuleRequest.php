<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

final readonly class LeadScoreRuleRequest
{
    public function __construct(
        public string $name,
        public LeadScoreTriggerKind $triggerKind,
        public int $points,
        public ?bool $enabled = null,
        public ?string $eventName = null,
        public ?string $fieldKey = null,
        public CampaignContactFieldType|string|null $fieldType = null,
        public ?string $textValue = null,
        public ?int $integerValue = null,
        public ?bool $booleanValue = null,
        public ?string $dateValue = null,
        public ?int $maxPerContact = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return array_filter([
            'name' => $this->name,
            'enabled' => $this->enabled,
            'triggerKind' => $this->triggerKind->value,
            'eventName' => $this->eventName,
            'fieldKey' => $this->fieldKey,
            'fieldType' => $this->fieldType instanceof CampaignContactFieldType ? $this->fieldType->value : $this->fieldType,
            'textValue' => $this->textValue,
            'integerValue' => $this->integerValue,
            'booleanValue' => $this->booleanValue,
            'dateValue' => $this->dateValue,
            'points' => $this->points,
            'maxPerContact' => $this->maxPerContact,
        ], static fn (mixed $value): bool => $value !== null);
    }
}
