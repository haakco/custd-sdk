<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Admin\Notification\AlertMember;
use HaakCo\Custd\Fields;

/**
 * SiteAlertDestination is where one Site's finding, outage and error alerts go. With no recipients
 * the tenant's own alert destinations apply; with some, the Site's alerts are emailed to those
 * company members instead, so a reseller can alert the member who looks after the site.
 */
final readonly class SiteAlertDestination
{
    /** @param list<AlertMember> $recipients */
    public function __construct(
        public string $siteUuid,
        public array $recipients = [],
        public ?SiteErrorAlertRoute $errorAlerts = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $errorAlerts = Fields::optionalObject($payload, 'errorAlerts');

        return new self(
            Fields::string($payload, 'siteUuid'),
            AlertMember::listFrom($payload, 'recipients'),
            $errorAlerts === null ? null : SiteErrorAlertRoute::fromPayload($errorAlerts),
        );
    }
}
