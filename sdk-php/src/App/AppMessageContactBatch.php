<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

/** Names seen on one source. The connector must name its source generation. */
final readonly class AppMessageContactBatch
{
    /**
     * @param list<AppMessageContact> $contacts
     * @param list<AppMessageChatName> $chatNames
     */
    public function __construct(
        public AppMessageSource $source,
        public array $contacts = [],
        public array $chatNames = [],
        public ?int $sourceGeneration = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $payload = [
            'source' => $this->source->value,
            'contacts' => array_map(static fn (AppMessageContact $item): array => $item->serialise(), $this->contacts),
            'chatNames' => array_map(static fn (AppMessageChatName $item): array => $item->serialise(), $this->chatNames),
        ];
        if ($this->sourceGeneration !== null) {
            $payload['sourceGeneration'] = $this->sourceGeneration;
        }

        return $payload;
    }
}
