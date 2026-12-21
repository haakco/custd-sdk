<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ErrorIssue;

use HaakCo\Custd\Fields;

final readonly class SourceMapSummary
{
    public function __construct(
        public string $artifactPath,
        public int $byteSize,
        public string $contentSha256,
        public string $createdAt,
        public string $releaseName,
        public string $siteUuid,
        public string $uuid,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'artifactPath'),
            Fields::integer($payload, 'byteSize'),
            Fields::string($payload, 'contentSha256'),
            Fields::string($payload, 'createdAt'),
            Fields::string($payload, 'releaseName'),
            Fields::string($payload, 'siteUuid'),
            Fields::string($payload, 'uuid'),
        );
    }
}
