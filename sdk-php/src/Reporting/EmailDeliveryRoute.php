<?php

declare(strict_types=1);

namespace HaakCo\Custd\Reporting;

final class EmailDeliveryRoute
{
    public const SHARED_POOL = 'shared_pool';
    public const DEDICATED = 'dedicated';
    public const MAILBOX = 'mailbox';
}
