<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tracing;

/** Why a trace is sent that chance did not pick. Custd leaves these out of rates. */
enum KeptReason: string
{
    case Error = 'error';
    case Slow = 'slow';
}
