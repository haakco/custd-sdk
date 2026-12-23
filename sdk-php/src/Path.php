<?php

declare(strict_types=1);

namespace HaakCo\Custd;

/** @internal */
final class Path
{
    /** A value as one segment of a request path. A blank, "." or ".." value would call another route, so it is refused. */
    public static function segment(string|int $value): string
    {
        $text = (string) $value;
        if (in_array(trim($text), ['', '.', '..'], true)) {
            throw new \InvalidArgumentException('custd: a value in the request path must not be blank, "." or ".."');
        }

        return rawurlencode($text);
    }
}
