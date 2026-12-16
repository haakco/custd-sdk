<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ProtectedDomain;

/** `search` matches part of a name and `source` is a ProtectedDomainSource; unset values use the server's defaults. */
final readonly class ProtectedDomainListQuery
{
    public function __construct(
        public ?string $search = null,
        public ?string $source = null,
        public ?int $limit = null,
        public ?int $offset = null,
    ) {
    }

    /** @return array<string, string|int|null> */
    public function query(): array
    {
        return ['search' => $this->search, 'source' => $this->source, 'limit' => $this->limit, 'offset' => $this->offset];
    }
}
