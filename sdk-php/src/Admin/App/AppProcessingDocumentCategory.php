<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

use HaakCo\Custd\Fields;

/** Tenant-defined document category for app processing classification. */
final readonly class AppProcessingDocumentCategory
{
    public function __construct(
        public string $slug,
        public string $label,
        public ?string $description = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'slug'),
            Fields::string($payload, 'label'),
            Fields::optionalString($payload, 'description'),
        );
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $payload = [
            'slug' => $this->slug,
            'label' => $this->label,
        ];
        if ($this->description !== null) {
            $payload['description'] = $this->description;
        }

        return $payload;
    }
}
