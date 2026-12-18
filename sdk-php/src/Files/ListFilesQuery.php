<?php

declare(strict_types=1);

namespace HaakCo\Custd\Files;

/** Optional query filters for listing organisation files. */
final readonly class ListFilesQuery
{
    public function __construct(
        public ?string $profile = null,
        public ?int $limit = null,
        public ?int $offset = null,
    ) {
    }

    /** @return array<string, string|int|null> */
    public function toQuery(): array
    {
        return [
            'profile' => $this->profile,
            'limit' => $this->limit,
            'offset' => $this->offset,
        ];
    }
}
