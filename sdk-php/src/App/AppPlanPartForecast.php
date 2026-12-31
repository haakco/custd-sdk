<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

/**
 * Per-part completion and critical-path statistics within a plan forecast.
 */
final readonly class AppPlanPartForecast
{
    public function __construct(
        public string $itemUuid,
        public bool $required,
        public float $criticalPathFraction,
        public ?string $completedAt = null,
        public ?string $completionMedian = null,
        public ?AppForecastInterval $completionInterval = null,
        public ?float $horizonMissFraction = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'itemUuid'),
            Fields::boolean($payload, 'required'),
            Fields::number($payload, 'criticalPathFraction'),
            Fields::optionalString($payload, 'completedAt'),
            Fields::optionalString($payload, 'completionMedian'),
            isset($payload->completionInterval)
                ? AppForecastInterval::fromPayload(Fields::object($payload, 'completionInterval'))
                : null,
            Fields::optionalNumber($payload, 'horizonMissFraction'),
        );
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $body = [
            'itemUuid' => $this->itemUuid,
            'required' => $this->required,
            'criticalPathFraction' => $this->criticalPathFraction,
        ];
        if ($this->completedAt !== null) {
            $body['completedAt'] = $this->completedAt;
        }
        if ($this->completionMedian !== null) {
            $body['completionMedian'] = $this->completionMedian;
        }
        if ($this->completionInterval !== null) {
            $body['completionInterval'] = $this->completionInterval->serialise();
        }
        if ($this->horizonMissFraction !== null) {
            $body['horizonMissFraction'] = $this->horizonMissFraction;
        }

        return $body;
    }
}
