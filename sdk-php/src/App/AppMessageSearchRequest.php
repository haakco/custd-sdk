<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

/**
 * The query holds up to 512 characters: words, a quoted phrase or a whole number. Blank browses.
 * personUuid keeps only the messages that person wrote, under any of their linked addresses.
 */
final readonly class AppMessageSearchRequest
{
    public function __construct(
        public ?string $query = null,
        public ?string $sender = null,
        public ?AppMessageSource $source = null,
        public ?string $threadId = null,
        public ?string $from = null,
        public ?string $to = null,
        public ?int $limit = null,
        public ?string $cursor = null,
        public ?AppMessageAttachmentFilter $attachment = null,
        public ?string $personUuid = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return array_filter([
            'query' => $this->query,
            'sender' => $this->sender,
            'source' => $this->source?->value,
            'threadId' => $this->threadId,
            'from' => $this->from,
            'to' => $this->to,
            'limit' => $this->limit,
            'cursor' => $this->cursor,
            'attachment' => $this->attachment?->value,
            'personUuid' => $this->personUuid,
        ], static fn (mixed $value): bool => $value !== null);
    }
}
