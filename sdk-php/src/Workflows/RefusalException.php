<?php

declare(strict_types=1);

namespace HaakCo\Custd\Workflows;

/**
 * Throw this from a step to stop the run at once. Custd shows the reason, at most 500 characters, on the run, which then
 * needs attention. After any other exception Custd tries the step again.
 */
final class RefusalException extends \RuntimeException
{
    public function __construct(public readonly string $reason)
    {
        parent::__construct($reason);
    }
}
