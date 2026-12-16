<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

enum CRMSyncDeliveryState: string
{
    case Pending = 'pending';
    case Sent = 'sent';
    case Failed = 'failed';
    case Revoked = 'revoked';
}
