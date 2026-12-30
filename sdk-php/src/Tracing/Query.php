<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tracing;

/** One database query of a trace. Its text still holds values: only SqlText may turn it into something to send. */
final readonly class Query
{
    public string $sql;

    /** @param string $system The OpenTelemetry db.system.name, such as postgresql. */
    public function __construct(public string $system, string $sql, public int $startNs, public int $durationNs)
    {
        $this->sql = substr($sql, 0, SqlText::MAX_INPUT_BYTES);
    }
}
