<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteMailSubject is a mail server the domain's MX records name, or an address it sends from. */
final readonly class SiteMailSubject
{
    /**
     * @param list<MailCheck> $checks
     * @param string|null $address set for a sending address; null for a mail server
     */
    public function __construct(
        public string $host,
        public array $checks,
        public ?string $address = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'host'),
            array_map(MailCheck::fromPayload(...), Fields::objects($payload, 'checks')),
            Fields::optionalString($payload, 'address'),
        );
    }
}
