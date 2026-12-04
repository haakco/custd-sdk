<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

final readonly class CampaignContactField
{
    public function __construct(
        public string $key,
        public string $label,
        public CampaignContactFieldType $type,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'key'),
            Fields::string($payload, 'label'),
            CampaignContactFieldType::from(Fields::string($payload, 'type')),
        );
    }

    /** @return array{key: string, label: string, type: string} */
    public function serialise(): array
    {
        return ['key' => $this->key, 'label' => $this->label, 'type' => $this->type->value];
    }
}
