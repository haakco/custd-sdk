<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

/** Up to 500 address pairs on one source. The connector must name its source generation. */
final readonly class AppMessageAliasBatch
{
    /** @param list<AppMessageAlias> $aliases */
    public function __construct(
        public AppMessageSource $source,
        public array $aliases,
        public ?int $sourceGeneration = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $payload = [
            'source' => $this->source->value,
            'aliases' => array_map(static fn (AppMessageAlias $item): array => $item->serialise(), $this->aliases),
        ];
        if ($this->sourceGeneration !== null) {
            $payload['sourceGeneration'] = $this->sourceGeneration;
        }

        return $payload;
    }
}
