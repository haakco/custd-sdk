<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

enum LeadScoreTriggerKind: string
{
    case Event = 'event';
    case Field = 'field';
}
