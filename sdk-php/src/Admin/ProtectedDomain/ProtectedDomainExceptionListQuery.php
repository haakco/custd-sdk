<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ProtectedDomain;

/** `search` matches part of the name, company slug or company name; unset values use the server's defaults. */
final readonly class ProtectedDomainExceptionListQuery
{
    public function __construct(
        public ?string $search = null,
        public ?int $limit = null,
        public ?int $offset = null,
    ) {
    }

    /** @return array<string, string|int|null> */
    public function query(): array
    {
        return ['search' => $this->search, 'limit' => $this->limit, 'offset' => $this->offset];
    }
}
