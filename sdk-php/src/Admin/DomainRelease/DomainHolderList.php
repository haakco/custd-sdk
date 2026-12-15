<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\DomainRelease;

use HaakCo\Custd\Fields;

/** Every company's holdings of one exact name. */
final readonly class DomainHolderList
{
    /** @param list<DomainHolding> $holders */
    public function __construct(
        public string $name,
        public array $holders,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'name'),
            array_map(DomainHolding::fromPayload(...), Fields::objects($payload, 'holders')),
        );
    }
}
