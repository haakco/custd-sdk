<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** The app's database exports, newest first. */
final readonly class DatabaseExportList
{
    /** @param list<DatabaseExport> $exports */
    public function __construct(public array $exports)
    {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(array_map(DatabaseExport::fromPayload(...), Fields::optionalObjects($payload, 'exports') ?? []));
    }
}
