<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

use HaakCo\Custd\Fields;

final readonly class AppProcessingJobList
{
    /**
     * @param list<AppProcessingJob> $jobs
     */
    public function __construct(public array $jobs)
    {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(AppProcessingJob::fromPayload(...), Fields::objects($payload, 'jobs')),
        );
    }
}
