<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ProtectedDomain;

use HaakCo\Custd\Fields;

/** One exported name. A name held by both sources appears once per ProtectedDomainSource. */
final readonly class ProtectedDomainExportName
{
    public function __construct(
        public string $name,
        public string $source,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'name'),
            Fields::string($payload, 'source'),
        );
    }
}
