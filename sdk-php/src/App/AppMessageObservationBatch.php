<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

/** Sightings of messages from one source. The connector must name its source generation. */
final readonly class AppMessageObservationBatch
{
    /** @param list<AppMessageObservation> $observations */
    public function __construct(
        public AppMessageSource $source,
        public array $observations,
        public ?int $sourceGeneration = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $payload = [
            'source' => $this->source->value,
            'observations' => array_map(
                static fn (AppMessageObservation $item): array => $item->serialise(),
                $this->observations,
            ),
        ];
        if ($this->sourceGeneration !== null) {
            $payload['sourceGeneration'] = $this->sourceGeneration;
        }

        return $payload;
    }
}
