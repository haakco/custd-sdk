<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/**
 * Filter parameters for the company-wide staff Inbox queue. `$tag` is a tag's name. `$mergeFor` is a ticket
 * UUID, and lists only the tickets it can be merged into.
 */
final readonly class ListQueueQuery
{
    public function __construct(
        public ?string $view = null,
        public ?string $status = null,
        public ?string $deskUuid = null,
        public ?string $environmentUuid = null,
        public ?string $mailboxUuid = null,
        public ?string $source = null,
        public ?string $query = null,
        public ?int $limit = null,
        public ?string $cursor = null,
        public ?string $errorUuid = null,
        public ?string $tag = null,
        public ?string $mergeFor = null,
    ) {
    }

    /** @return array<string, string|int|null> */
    public function toQuery(): array
    {
        return [
            'view' => $this->view,
            'status' => $this->status,
            'deskUuid' => $this->deskUuid,
            'environmentUuid' => $this->environmentUuid,
            'mailboxUuid' => $this->mailboxUuid,
            'source' => $this->source,
            'q' => $this->query,
            'errorUuid' => $this->errorUuid,
            'tag' => $this->tag,
            'mergeFor' => $this->mergeFor,
            'limit' => $this->limit,
            'cursor' => $this->cursor,
        ];
    }
}
