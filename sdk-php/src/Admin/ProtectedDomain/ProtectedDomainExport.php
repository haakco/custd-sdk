<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ProtectedDomain;

use HaakCo\Custd\Fields;

/** The whole protected list. Keep `etag` and send it on the next export. */
final readonly class ProtectedDomainExport
{
    /** @param list<ProtectedDomainExportName> $names */
    public function __construct(
        public array $names,
        public ?string $etag,
    ) {
    }

    public static function fromPayload(\stdClass $payload, ?string $etag): self
    {
        return new self(
            array_map(ProtectedDomainExportName::fromPayload(...), Fields::objects($payload, 'names')),
            $etag,
        );
    }
}
