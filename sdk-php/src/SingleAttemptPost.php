<?php

declare(strict_types=1);

namespace HaakCo\Custd;

/** @internal One POST for data that may be lost: no retry, no redirect, two seconds in total. */
final class SingleAttemptPost
{
    private const MAX_ANSWER_BYTES = 4096;

    /**
     * @param list<string> $headers
     * @return int the HTTP status
     */
    public static function send(string $url, string $body, array $headers, int $connectTimeoutMs): int
    {
        $handle = curl_init($url);
        if ($handle === false) {
            throw new \RuntimeException('custd: transport unavailable');
        }
        $received = 0;
        curl_setopt_array($handle, [
            CURLOPT_CUSTOMREQUEST => 'POST',
            CURLOPT_POSTFIELDS => $body,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_CONNECTTIMEOUT_MS => $connectTimeoutMs,
            CURLOPT_TIMEOUT_MS => 2000,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_PROTOCOLS => CURLPROTO_HTTPS | CURLPROTO_HTTP,
            CURLOPT_WRITEFUNCTION => static function ($handle, string $chunk) use (&$received): int {
                $received += strlen($chunk);

                return $received <= self::MAX_ANSWER_BYTES ? strlen($chunk) : 0;
            },
        ]);
        if (curl_exec($handle) === false) {
            throw new \RuntimeException('custd: transport unavailable');
        }

        return (int) curl_getinfo($handle, CURLINFO_RESPONSE_CODE);
    }
}
