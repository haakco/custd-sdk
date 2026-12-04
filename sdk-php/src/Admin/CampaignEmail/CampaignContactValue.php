<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

final readonly class CampaignContactValue
{
    public function __construct(
        public string $key,
        public ?string $text = null,
        public ?int $integer = null,
        public ?bool $boolean = null,
        public ?string $date = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'key'),
            Fields::optionalString($payload, 'text'),
            Fields::optionalInteger($payload, 'integer'),
            Fields::optionalBoolean($payload, 'boolean'),
            Fields::optionalString($payload, 'date'),
        );
    }

    /** @return array<string, string|int|bool> */
    public function serialise(): array
    {
        return array_filter(get_object_vars($this), static fn ($value): bool => $value !== null);
    }
}
