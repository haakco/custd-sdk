<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteDNSCheck is a domain's DNS check; snapshot is the last completed reading, null before the first. */
final readonly class SiteDNSCheck
{
    /**
     * @param SiteDNSCheckState::* $state
     */
    public function __construct(
        public string $domainUuid,
        public string $state,
        public ?string $lastFailure = null,
        public ?SiteDNSSnapshot $snapshot = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $snapshot = Fields::optionalObject($payload, 'snapshot');

        return new self(
            Fields::string($payload, 'domainUuid'),
            Fields::string($payload, 'state'),
            Fields::optionalString($payload, 'lastFailure'),
            $snapshot === null ? null : SiteDNSSnapshot::fromPayload($snapshot),
        );
    }
}
