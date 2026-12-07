<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteMailSender is a public IP address that sends the domain's mail, and the name its reverse DNS should give. */
final readonly class SiteMailSender
{
    public function __construct(
        public string $address,
        public string $name,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(Fields::string($payload, 'address'), Fields::string($payload, 'name'));
    }

    /** @return array{address: string, name: string} */
    public function toPayload(): array
    {
        return ['address' => $this->address, 'name' => $this->name];
    }
}
