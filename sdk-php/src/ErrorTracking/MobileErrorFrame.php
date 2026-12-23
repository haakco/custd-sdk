<?php

declare(strict_types=1);

namespace HaakCo\Custd\ErrorTracking;

/** One sanitised stack frame: a relative filename without URLs or absolute paths, and its line (from 1). */
final readonly class MobileErrorFrame
{
    public function __construct(
        public string $filename,
        public int $lineno,
        public ?int $colno = null,
        public ?string $function = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $body = [
            'filename' => $this->filename,
            'lineno' => $this->lineno,
        ];
        if ($this->colno !== null) {
            $body['colno'] = $this->colno;
        }
        if ($this->function !== null) {
            $body['function'] = $this->function;
        }

        return $body;
    }
}
