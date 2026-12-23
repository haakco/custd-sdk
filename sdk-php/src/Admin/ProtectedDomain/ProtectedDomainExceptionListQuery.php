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
}
