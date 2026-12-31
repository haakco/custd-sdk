<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

/**
 * The plan payload of a plan app item (mirrors AppPlan in sdk-js/src/app-items.ts;
 * named AppItemPlan because HaakCo\Custd\Admin\App\AppPlan is the entitlements plan).
 */
final readonly class AppItemPlan
{
    /**
     * @param list<AppPlanPart> $parts
     */
    public function __construct(
        public int $revision,
        public array $parts,
        public ?string $name = null,
        public ?string $deadline = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'revision'),
            array_map(AppPlanPart::fromPayload(...), Fields::objects($payload, 'parts')),
            Fields::optionalString($payload, 'name'),
            Fields::optionalString($payload, 'deadline'),
        );
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $body = [
            'revision' => $this->revision,
            'parts' => array_map(static fn (AppPlanPart $part): array => $part->serialise(), $this->parts),
        ];
        if ($this->name !== null) {
            $body['name'] = $this->name;
        }
        if ($this->deadline !== null) {
            $body['deadline'] = $this->deadline;
        }

        return $body;
    }
}
