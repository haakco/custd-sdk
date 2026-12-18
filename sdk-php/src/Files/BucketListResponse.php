<?php

declare(strict_types=1);

namespace HaakCo\Custd\Files;

use HaakCo\Custd\Fields;

/** List of client-facing S3 buckets in an environment. */
final readonly class BucketListResponse
{
    /**
     * @param list<BucketResponse> $buckets
     */
    public function __construct(
        public array $buckets,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $buckets = [];
        foreach (Fields::objects($payload, 'buckets') as $row) {
            $buckets[] = BucketResponse::fromPayload($row);
        }

        return new self($buckets);
    }
}
