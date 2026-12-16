<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** Every per-organisation database in one project environment. */
final readonly class OrgDatabaseList
{
    /** @param list<OrgDatabase> $orgDatabases */
    public function __construct(public array $orgDatabases)
    {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $items = [];
        foreach (Fields::objects($payload, 'orgDatabases') as $item) {
            $items[] = OrgDatabase::fromPayload($item);
        }

        return new self($items);
    }
}
