<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use Illuminate\Http\Request;

/** Reads request bodies. Laravel's `$request->input()` also reads the query string, which ends up in access logs. */
final class Body
{
    private const int MAX_JSON_BYTES = 1024 * 1024;

    /** @return array<string, mixed> */
    public static function json(Request $request): array
    {
        $body = json_decode(self::raw($request, self::MAX_JSON_BYTES));
        abort_unless($body instanceof \stdClass, 400, 'invalid_json');

        return get_object_vars($body);
    }

    public static function raw(Request $request, int $maxBytes): string
    {
        abort_if((int) $request->header('Content-Length') > $maxBytes, 413);
        $body = $request->getContent();
        abort_if(strlen($body) > $maxBytes, 413);

        return $body;
    }
}
