<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

use HaakCo\Custd\Fields;

/** ClientReleaseSummary is one client release in a list, without its file manifest. */
final readonly class ClientReleaseSummary
{
    /**
     * @param ClientReleaseState::* $state
     */
    public function __construct(
        public string $releaseId,
        public string $version,
        public string $state,
        public int $fileCount,
        public int $totalBytes,
        public string $createdAt,
        public ?string $minimumVersion = null,
        public ?string $verifiedAt = null,
        public ?string $withdrawnAt = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'releaseId'),
            Fields::string($payload, 'version'),
            Fields::string($payload, 'state'),
            Fields::integer($payload, 'fileCount'),
            Fields::integer($payload, 'totalBytes'),
            Fields::string($payload, 'createdAt'),
            Fields::optionalString($payload, 'minimumVersion'),
            Fields::optionalString($payload, 'verifiedAt'),
            Fields::optionalString($payload, 'withdrawnAt'),
        );
    }
}
