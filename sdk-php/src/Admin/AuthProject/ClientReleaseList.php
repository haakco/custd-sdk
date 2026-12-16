<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

use HaakCo\Custd\Fields;

/** ClientReleaseList is an environment's most recent client releases, newest first. */
final readonly class ClientReleaseList
{
    /** @param list<ClientReleaseSummary> $releases */
    public function __construct(public array $releases = [])
    {
    }

    public static function fromPayload(mixed $payload): self
    {
        $object = Fields::jsonObject($payload, 'client release list');

        return new self(array_map(ClientReleaseSummary::fromPayload(...), Fields::objects($object, 'releases')));
    }
}
