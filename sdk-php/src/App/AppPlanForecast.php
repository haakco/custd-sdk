<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

/**
 * Completion forecast of an app item plan.
 */
final readonly class AppPlanForecast
{
    /**
     * @param list<string> $missingParts
     * @param list<AppPlanProgressPoint> $observedProgress
     * @param list<AppPlanProgressBand> $projectedProgress
     * @param list<AppPlanPartForecast> $parts
     */
    public function __construct(
        public int $revision,
        public string $asOf,
        public string $horizon,
        public string $model,
        public int $requiredParts,
        public int $completedParts,
        public array $missingParts,
        public ?int $canceledParts = null,
        public ?float $deadlineProbability = null,
        public ?string $median = null,
        public ?string $previousMedian = null,
        public ?string $lower = null,
        public ?string $upper = null,
        public ?float $horizonMissFraction = null,
        public array $observedProgress = [],
        public array $projectedProgress = [],
        public array $parts = [],
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'revision'),
            Fields::string($payload, 'asOf'),
            Fields::string($payload, 'horizon'),
            Fields::string($payload, 'model'),
            Fields::integer($payload, 'requiredParts'),
            Fields::integer($payload, 'completedParts'),
            Fields::strings($payload, 'missingParts'),
            Fields::optionalInteger($payload, 'canceledParts'),
            Fields::optionalNumber($payload, 'deadlineProbability'),
            Fields::optionalString($payload, 'median'),
            Fields::optionalString($payload, 'previousMedian'),
            Fields::optionalString($payload, 'lower'),
            Fields::optionalString($payload, 'upper'),
            Fields::optionalNumber($payload, 'horizonMissFraction'),
            array_map(
                AppPlanProgressPoint::fromPayload(...),
                Fields::optionalObjects($payload, 'observedProgress') ?? [],
            ),
            array_map(
                AppPlanProgressBand::fromPayload(...),
                Fields::optionalObjects($payload, 'projectedProgress') ?? [],
            ),
            array_map(
                AppPlanPartForecast::fromPayload(...),
                Fields::optionalObjects($payload, 'parts') ?? [],
            ),
        );
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $body = [
            'revision' => $this->revision,
            'asOf' => $this->asOf,
            'horizon' => $this->horizon,
            'model' => $this->model,
            'requiredParts' => $this->requiredParts,
            'completedParts' => $this->completedParts,
            'missingParts' => $this->missingParts,
        ];
        if ($this->canceledParts !== null) {
            $body['canceledParts'] = $this->canceledParts;
        }
        if ($this->deadlineProbability !== null) {
            $body['deadlineProbability'] = $this->deadlineProbability;
        }
        if ($this->median !== null) {
            $body['median'] = $this->median;
        }
        if ($this->previousMedian !== null) {
            $body['previousMedian'] = $this->previousMedian;
        }
        if ($this->lower !== null) {
            $body['lower'] = $this->lower;
        }
        if ($this->upper !== null) {
            $body['upper'] = $this->upper;
        }
        if ($this->horizonMissFraction !== null) {
            $body['horizonMissFraction'] = $this->horizonMissFraction;
        }
        if ($this->observedProgress !== []) {
            $body['observedProgress'] = array_map(
                static fn (AppPlanProgressPoint $point): array => $point->serialise(),
                $this->observedProgress,
            );
        }
        if ($this->projectedProgress !== []) {
            $body['projectedProgress'] = array_map(
                static fn (AppPlanProgressBand $band): array => $band->serialise(),
                $this->projectedProgress,
            );
        }
        if ($this->parts !== []) {
            $body['parts'] = array_map(
                static fn (AppPlanPartForecast $part): array => $part->serialise(),
                $this->parts,
            );
        }

        return $body;
    }
}
