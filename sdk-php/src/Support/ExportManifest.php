<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Contents and checksums of a support export zip archive. */
final readonly class ExportManifest
{
    /** @param array<string, string> $checksums */
    public function __construct(
        public string $formatVersion,
        public string $exportedAt,
        public string $scope,
        public string $deskUuid,
        public ExportCounts $counts,
        public array $checksums,
        public ?string $accountUuid = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'formatVersion'),
            Fields::string($payload, 'exportedAt'),
            Fields::string($payload, 'scope'),
            Fields::string($payload, 'deskUuid'),
            ExportCounts::fromPayload(Fields::object($payload, 'counts')),
            Fields::optionalStringMap($payload, 'checksums'),
            Fields::optionalString($payload, 'accountUuid'),
        );
    }
}
