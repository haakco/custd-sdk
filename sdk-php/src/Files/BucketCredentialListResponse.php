<?php

declare(strict_types=1);

namespace HaakCo\Custd\Files;

use HaakCo\Custd\Fields;

/** List of access credentials for a client-facing S3 bucket. */
final readonly class BucketCredentialListResponse
{
    /**
     * @param list<BucketCredentialSummary> $credentials
     */
    public function __construct(
        public array $credentials,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $credentials = [];
        foreach (Fields::objects($payload, 'credentials') as $row) {
            $credentials[] = BucketCredentialSummary::fromPayload($row);
        }

        return new self($credentials);
    }
}
