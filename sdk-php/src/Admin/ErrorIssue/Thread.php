<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ErrorIssue;

use HaakCo\Custd\Fields;

/** One thread captured with the error. */
final readonly class Thread
{
    /** @param list<Frame> $frames */
    public function __construct(
        public ?string $id = null,
        public ?string $name = null,
        public ?bool $crashed = null,
        public ?bool $current = null,
        public array $frames = [],
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::optionalString($payload, 'id'),
            Fields::optionalString($payload, 'name'),
            Fields::optionalBoolean($payload, 'crashed'),
            Fields::optionalBoolean($payload, 'current'),
            array_map(Frame::fromPayload(...), Fields::optionalObjects($payload, 'frames') ?? []),
        );
    }
}
