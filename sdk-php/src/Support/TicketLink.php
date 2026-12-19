<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** External https link attached to a support ticket. */
final readonly class TicketLink
{
    public function __construct(
        public string $kind,
        public string $id,
        public string $url,
        public ?string $label = null,
        public ?string $linkUuid = null,
        public bool $staffOnly = false,
        public ?string $createdAt = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'kind'),
            Fields::string($payload, 'id'),
            Fields::string($payload, 'url'),
            Fields::optionalString($payload, 'label'),
            Fields::optionalString($payload, 'linkUuid'),
            Fields::optionalBoolean($payload, 'staffOnly') ?? false,
            Fields::optionalString($payload, 'createdAt'),
        );
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $out = ['kind' => $this->kind, 'id' => $this->id, 'url' => $this->url];
        if ($this->label !== null && $this->label !== '') {
            $out['label'] = $this->label;
        }
        if ($this->staffOnly) {
            $out['staffOnly'] = true;
        }

        return $out;
    }
}
