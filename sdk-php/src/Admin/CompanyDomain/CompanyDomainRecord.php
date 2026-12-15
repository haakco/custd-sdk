<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CompanyDomain;

use HaakCo\Custd\Fields;

/** The one DNS record that proves a domain; `type` is always TXT. */
final readonly class CompanyDomainRecord
{
    public function __construct(
        public string $type,
        public string $name,
        public string $value,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'type'),
            Fields::string($payload, 'name'),
            Fields::string($payload, 'value'),
        );
    }
}
