<?php

declare(strict_types=1);

namespace HaakCo\Custd\ErrorTracking;

/** One code location: a file name without its path, a line and an optional column. */
final readonly class CaptureFrame
{
    public function __construct(public string $filename, public int $lineno, public ?int $colno = null)
    {
        if (preg_match('/^[A-Za-z0-9_.+\[\]-]{1,128}\.(?:go|[cm]?js|jsx|tsx?|bundle)$/D', $filename) !== 1
            || $lineno < 1 || $lineno > 1_000_000
            || ($colno !== null && ($colno < 0 || $colno > 2_147_483_647))
        ) {
            throw new \InvalidArgumentException('custd: invalid error capture frame');
        }
    }
}
