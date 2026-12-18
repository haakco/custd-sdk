<?php

declare(strict_types=1);

namespace HaakCo\Custd\Files;

use HaakCo\Custd\Fields;

/** Signed download grant metadata returned by files-api. */
final readonly class DownloadGrant
{
    public function __construct(
        public string $grantToken,
        public string $downloadUrl,
        public string $disposition,
        public string $expiresAt,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'grantToken'),
            Fields::string($payload, 'downloadUrl'),
            Fields::string($payload, 'disposition'),
            Fields::string($payload, 'expiresAt'),
        );
    }
}
