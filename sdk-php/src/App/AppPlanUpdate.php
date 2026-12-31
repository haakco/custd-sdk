<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

/**
 * Request to update an app item plan's deadline and parts with optimistic concurrency.
 */
final readonly class AppPlanUpdate
{
    /**
     * @param list<AppPlanPartUpdate> $parts
     */
    public function __construct(
        public int $expectedRevision,
        public array $parts,
        public ?string $deadline = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'expectedRevision'),
            array_map(AppPlanPartUpdate::fromPayload(...), Fields::objects($payload, 'parts')),
            Fields::optionalString($payload, 'deadline'),
        );
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $body = [
            'expectedRevision' => $this->expectedRevision,
            'parts' => array_map(static fn (AppPlanPartUpdate $part): array => $part->serialise(), $this->parts),
        ];
        if ($this->deadline !== null) {
            $body['deadline'] = $this->deadline;
        }

        return $body;
    }
}
