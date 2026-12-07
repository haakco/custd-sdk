<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteMailCheck is a domain's sending addresses and mail check; snapshot is null until the first completes. */
final readonly class SiteMailCheck
{
    /**
     * @param SiteDNSCheckState::* $state
     * @param list<SiteMailSender> $senders
     */
    public function __construct(
        public string $domainUuid,
        public string $state,
        public array $senders,
        public ?SiteMailSnapshot $snapshot = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $snapshot = Fields::optionalObject($payload, 'snapshot');

        return new self(
            Fields::string($payload, 'domainUuid'),
            Fields::string($payload, 'state'),
            array_map(SiteMailSender::fromPayload(...), Fields::objects($payload, 'senders')),
            $snapshot === null ? null : SiteMailSnapshot::fromPayload($snapshot),
        );
    }
}
