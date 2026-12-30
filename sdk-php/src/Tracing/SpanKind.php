<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tracing;

/** The OTLP numbers of the span kinds that this SDK sends. */
enum SpanKind: int
{
    case Server = 2;
    case Client = 3;
    case Consumer = 5;
}
