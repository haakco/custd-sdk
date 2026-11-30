<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

/** One keyed sighting of a message. authorAddress is required for incoming messages. */
final readonly class AppMessageObservation
{
    public function __construct(
        public string $observationSource,
        public string $recordKey,
        public string $chatAddress,
        public string $direction,
        public string $timestamp,
        public string $text,
        public ?string $authorAddress = null,
        public ?string $providerMessageId = null,
        public ?string $previousRecordKey = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return array_filter([
            'observationSource' => $this->observationSource,
            'recordKey' => $this->recordKey,
            'previousRecordKey' => $this->previousRecordKey,
            'chatAddress' => $this->chatAddress,
            'authorAddress' => $this->authorAddress,
            'direction' => $this->direction,
            'providerMessageId' => $this->providerMessageId,
            'timestamp' => $this->timestamp,
            'text' => $this->text,
        ], static fn (?string $value): bool => $value !== null);
    }
}
