<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\EmailRelay;

use HaakCo\Custd\Fields;

final readonly class CampaignTestSelection
{
    /**
     * @param array<string, string> $values
     */
    public function __construct(
        public string $revision,
        public array $values,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(Fields::string($payload, 'revision'), Fields::stringMap($payload, 'values'));
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $body = [
            'revision' => $this->revision,
            'values' => (object) $this->values,
        ];

        return $body;
    }
}
