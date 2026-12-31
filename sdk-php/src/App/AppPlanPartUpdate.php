<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

/**
 * One part inside an AppPlanUpdate request.
 */
final readonly class AppPlanPartUpdate
{
    /**
     * @param list<string> $prerequisites
     */
    public function __construct(
        public string $itemUuid,
        public bool $required,
        public array $prerequisites,
        public ?bool $missing = null,
        #[\SensitiveParameter]
        public ?string $linkToken = null,
        public ?float $durationMinDays = null,
        public ?float $durationMaxDays = null,
        public ?string $durationStartedAt = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'itemUuid'),
            Fields::boolean($payload, 'required'),
            Fields::strings($payload, 'prerequisites'),
            Fields::optionalBoolean($payload, 'missing'),
            Fields::optionalString($payload, 'linkToken'),
            Fields::optionalNumber($payload, 'durationMinDays'),
            Fields::optionalNumber($payload, 'durationMaxDays'),
            Fields::optionalString($payload, 'durationStartedAt'),
        );
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $body = [
            'itemUuid' => $this->itemUuid,
            'required' => $this->required,
            'prerequisites' => $this->prerequisites,
        ];
        if ($this->missing !== null) {
            $body['missing'] = $this->missing;
        }
        if ($this->linkToken !== null) {
            $body['linkToken'] = $this->linkToken;
        }
        if ($this->durationMinDays !== null) {
            $body['durationMinDays'] = $this->durationMinDays;
        }
        if ($this->durationMaxDays !== null) {
            $body['durationMaxDays'] = $this->durationMaxDays;
        }
        if ($this->durationStartedAt !== null) {
            $body['durationStartedAt'] = $this->durationStartedAt;
        }

        return $body;
    }

    /** @return array<string, mixed> */
    public function __debugInfo(): array
    {
        return [
            'itemUuid' => $this->itemUuid,
            'required' => $this->required,
            'prerequisites' => $this->prerequisites,
            'missing' => $this->missing,
            'linkToken' => $this->linkToken === null ? null : '<redacted>',
            'durationMinDays' => $this->durationMinDays,
            'durationMaxDays' => $this->durationMaxDays,
            'durationStartedAt' => $this->durationStartedAt,
        ];
    }
}
