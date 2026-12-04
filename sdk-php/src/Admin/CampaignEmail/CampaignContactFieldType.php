<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

enum CampaignContactFieldType: string
{
    case Text = 'text';
    case Integer = 'integer';
    case Boolean = 'boolean';
    case Date = 'date';
}
