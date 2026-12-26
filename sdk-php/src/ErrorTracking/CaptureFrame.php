<?php

declare(strict_types=1);

namespace HaakCo\Custd\ErrorTracking;

/**
 * One code location: a safe basename or repo-relative path, line, optional column and function. $inApp is true for the
 * application's own code, false for a dependency, and null when the sender cannot tell.
 */
final readonly class CaptureFrame
{
    public function __construct(
        public string $filename,
        public int $lineno,
        public ?int $colno = null,
        public ?string $function = null,
        public ?bool $inApp = null,
    ) {
        if (strlen($filename) > 256
            || str_starts_with($filename, '/')
            || str_starts_with($filename, '\\')
            || str_contains($filename, '..')
            || preg_match('/^(?:[A-Za-z0-9_.+\[\]-]+\/)*[A-Za-z0-9_.+\[\]-]{1,128}\.(?:go|[cm]?js|jsx|tsx?|bundle)$/D', $filename) !== 1
            || ($function !== null && preg_match('/^[A-Za-z0-9_.$*\/#<>(){}\[\]-]{1,200}$/D', $function) !== 1)
            || $lineno < 1 || $lineno > 1_000_000
            || ($colno !== null && ($colno < 0 || $colno > 2_147_483_647))
        ) {
            throw new \InvalidArgumentException('custd: invalid error capture frame');
        }
    }
}
