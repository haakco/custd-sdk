<?php

declare(strict_types=1);

namespace HaakCo\Custd\Provisioning;

/** The mail one sending connection carries: newsletters (a bulk key) or receipts. */
enum SendingStream: string
{
    case Campaign = 'campaign';
    case Transactional = 'transactional';
}
