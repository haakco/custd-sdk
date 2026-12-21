<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ErrorIssue;

use HaakCo\Custd\Fields;

final readonly class ErrorIssueExport
{
    /**
     * @param ErrorIssueExportFormat::* $format
     * @param ErrorIssueExportStatus::* $status
     */
    public function __construct(
        public string $createdAt,
        public string $format,
        public int $issueCount,
        public string $status,
        public string $uuid,
        public ?string $appEnvironmentId = null,
        public ?string $completedAt = null,
        public ?string $errorMessage = null,
        public ?string $expiresAt = null,
        public ?string $objectKey = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'createdAt'),
            Fields::string($payload, 'format'),
            Fields::integer($payload, 'issueCount'),
            Fields::string($payload, 'status'),
            Fields::string($payload, 'uuid'),
            Fields::optionalString($payload, 'appEnvironmentId'),
            Fields::optionalString($payload, 'completedAt'),
            Fields::optionalString($payload, 'errorMessage'),
            Fields::optionalString($payload, 'expiresAt'),
            Fields::optionalString($payload, 'objectKey'),
        );
    }
}
