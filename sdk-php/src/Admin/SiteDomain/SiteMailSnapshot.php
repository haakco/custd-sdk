<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteMailSnapshot is every mail server and sending address checked together. */
final readonly class SiteMailSnapshot
{
    /** @param list<SiteMailSubject> $subjects */
    public function __construct(
        public string $checkedAt,
        public array $subjects,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'checkedAt'),
            array_map(SiteMailSubject::fromPayload(...), Fields::objects($payload, 'subjects')),
        );
    }
}
