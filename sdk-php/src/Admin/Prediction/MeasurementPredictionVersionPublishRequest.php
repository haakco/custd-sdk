<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Prediction;

final readonly class MeasurementPredictionVersionPublishRequest
{
    public function __construct(
        public string $createdBy,
        public mixed $definition,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return [
            'created_by' => $this->createdBy,
            'definition' => $this->definition,
        ];
    }
}
