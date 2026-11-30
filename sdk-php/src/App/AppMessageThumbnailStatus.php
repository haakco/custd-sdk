<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

/** What a client shows for an attachment's thumbnail. */
enum AppMessageThumbnailStatus: string
{
    case Pending = 'pending';
    case Ready = 'ready';
    case Failed = 'failed';
    case NotApplicable = 'not_applicable';
}
