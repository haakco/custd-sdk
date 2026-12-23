<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ErrorIssue;

use HaakCo\Custd\Fields;

/** One step recorded before the error. */
final readonly class Breadcrumb
{
    /** @param array<string, mixed> $data */
    public function __construct(
        public ?string $category = null,
        public array $data = [],
        public ?string $level = null,
        public ?string $message = null,
        public ?string $timestamp = null,
        public ?string $type = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::optionalString($payload, 'category'),
            get_object_vars(Fields::optionalObject($payload, 'data') ?? new \stdClass()),
            Fields::optionalString($payload, 'level'),
            Fields::optionalString($payload, 'message'),
            Fields::optionalString($payload, 'timestamp'),
            Fields::optionalString($payload, 'type'),
        );
    }
}
