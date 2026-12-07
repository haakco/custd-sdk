<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

final class CampaignJourneyStepKind
{
    public const SEND = 'send';

    public const WAIT = 'wait';

    public const CONDITION = 'condition';

    public const EXIT = 'exit';
}
