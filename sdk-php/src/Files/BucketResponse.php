<?php

declare(strict_types=1);

namespace HaakCo\Custd\Files;

use HaakCo\Custd\Fields;

/** Client-facing S3 bucket metadata returned by files-api. */
final readonly class BucketResponse
{
    public function __construct(
        public string $bucketId,
        public string $companyId,
        public string $projectId,
        public string $environmentId,
        public string $name,
        public string $status,
        public string $encryption,
        public string $createdBySubject,
        public string $createdAt,
        public string $updatedAt,
        public ?string $bucketName = null,
        public ?string $accessKeyHint = null,
        public ?string $statusMessage = null,
        public ?int $maximumBytes = null,
        public ?BucketConnection $connection = null,
        public ?BucketUsage $usage = null,
        public ?BucketVersioning $versioning = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $connection = Fields::optionalObject($payload, 'connection');
        $usage = Fields::optionalObject($payload, 'usage');
        $versioning = Fields::optionalObject($payload, 'versioning');

        return new self(
            Fields::string($payload, 'bucketId'),
            Fields::string($payload, 'companyId'),
            Fields::string($payload, 'projectId'),
            Fields::string($payload, 'environmentId'),
            Fields::string($payload, 'name'),
            Fields::string($payload, 'status'),
            Fields::string($payload, 'encryption'),
            Fields::string($payload, 'createdBySubject'),
            Fields::string($payload, 'createdAt'),
            Fields::string($payload, 'updatedAt'),
            Fields::optionalString($payload, 'bucketName'),
            Fields::optionalString($payload, 'accessKeyHint'),
            Fields::optionalString($payload, 'statusMessage'),
            Fields::optionalInteger($payload, 'maximumBytes'),
            $connection !== null ? BucketConnection::fromPayload($connection) : null,
            $usage !== null ? BucketUsage::fromPayload($usage) : null,
            $versioning !== null ? BucketVersioning::fromPayload($versioning) : null,
        );
    }
}
