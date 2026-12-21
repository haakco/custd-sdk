<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Site;

use HaakCo\Custd\Fields;

/** Safe metadata representation of a write-only public mobile error key (`site_mk_*`). */
final readonly class MobileErrorKey
{
    public function __construct(
        public string $keyUuid,
        public string $siteUuid,
        public string $name,
        public string $keyPrefix,
        public bool $enabled,
        public string $createdAt,
        public string $updatedAt,
        public ?string $expiresAt = null,
        public ?string $revokedAt = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'keyUuid'),
            Fields::string($payload, 'siteUuid'),
            Fields::string($payload, 'name'),
            Fields::string($payload, 'keyPrefix'),
            Fields::boolean($payload, 'enabled'),
            Fields::string($payload, 'createdAt'),
            Fields::string($payload, 'updatedAt'),
            Fields::optionalString($payload, 'expiresAt'),
            Fields::optionalString($payload, 'revokedAt'),
        );
    }
}
