<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

enum EmailAddressCheckStatus: string
{
    case Valid = 'valid';
    case Invalid = 'invalid';
    case Unknown = 'unknown';
}
