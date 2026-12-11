<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

final readonly class CRMConnectorList
{
    /** @param list<CRMConnector> $connectors */
    public function __construct(public array $connectors)
    {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(array_map(CRMConnector::fromPayload(...), Fields::objects($payload, 'connectors')));
    }
}
