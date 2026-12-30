<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tracing;

/** A place in a trace, as W3C traceparent names it: 32 and 16 lower-case hexadecimal characters. */
final readonly class TraceIds
{
    public function __construct(public string $traceId, public string $spanId)
    {
    }

    /** The caller's place in a trace, or null when the header is absent or malformed. */
    public static function fromTraceparent(?string $header): ?self
    {
        $isValid = preg_match('/^(?!ff)([0-9a-f]{2})-(?!0{32})([0-9a-f]{32})-(?!0{16})([0-9a-f]{16})-[0-9a-f]{2}(-.*)?$/D', $header ?? '', $part) === 1;
        if (! $isValid || ($part[1] === '00' && isset($part[4]))) {
            return null;
        }

        return new self($part[2], $part[3]);
    }
}
