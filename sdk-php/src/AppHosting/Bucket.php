<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** The environment's private bucket, sized in GiB. */
final readonly class Bucket
{
    public function __construct(public int $packageGib)
    {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(Fields::integer($payload, 'packageGib'));
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return ['packageGib' => $this->packageGib];
    }
}
