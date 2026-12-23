<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

use HaakCo\Custd\Admin\AuthProjectClient;

/** @internal */
trait CreateRequestHelpers
{
    /** Refuses what Custd would refuse, before a request is sent. */
    private function assertValid(): void
    {
        AuthProjectClient::assertIdentityMode($this->identityMode);
        AuthProjectClient::assertAudienceEntitlementMode($this->audienceEntitlementMode);
    }
}
