<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

/**
 * The conversation around one message. Without a cursor it returns the message and up to limit
 * (1-100, default 20) messages on each side; before or after loads the next page on that side only,
 * and they cannot be combined.
 */
final readonly class AppMessageContextRequest
{
    public const MAX_LIMIT = 100;

    public function __construct(
        public string $messageUuid,
        public ?int $limit = null,
        public ?string $before = null,
        public ?string $after = null,
    ) {
        if ($before !== null && $before !== '' && $after !== null && $after !== '') {
            throw new \InvalidArgumentException('custd: archive context takes before or after, not both');
        }
        if ($limit !== null && ($limit < 1 || $limit > self::MAX_LIMIT)) {
            throw new \InvalidArgumentException('custd: archive context limit must be 1 to ' . self::MAX_LIMIT);
        }
    }

    /** @return array<string, string> */
    public function query(): array
    {
        return array_filter([
            'limit' => $this->limit === null ? null : (string) $this->limit,
            'before' => $this->before,
            'after' => $this->after,
        ], static fn (?string $value): bool => $value !== null && $value !== '');
    }
}
