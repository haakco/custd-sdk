<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

/** Lists the archive owner's conversations for the conversation filter. A blank query lists all; limit is 1-50. */
final readonly class AppMessageChatsRequest
{
    public const MAX_LIMIT = 50;

    public function __construct(
        public ?string $query = null,
        public ?int $limit = null,
    ) {
        if ($limit !== null && ($limit < 1 || $limit > self::MAX_LIMIT)) {
            throw new \InvalidArgumentException('custd: archive chats limit must be 1 to ' . self::MAX_LIMIT);
        }
    }

    /** @return array<string, string> */
    public function query(): array
    {
        return array_filter([
            'query' => $this->query,
            'limit' => $this->limit === null ? null : (string) $this->limit,
        ], static fn (?string $value): bool => $value !== null && $value !== '');
    }
}
