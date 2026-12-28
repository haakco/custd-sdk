<?php

declare(strict_types=1);

namespace HaakCo\Custd;

/** Checks the signature Custd puts on webhook deliveries and durable job calls. */
final class CustdSignature
{
    public const WEBHOOK_HEADER = 'X-Custd-Webhook-Signature';
    public const JOB_HEADER = 'X-Custd-Job-Signature';
    public const JOB_PREVIOUS_HEADER = 'X-Custd-Job-Signature-Previous';
    public const DEFAULT_TOLERANCE_SECONDS = 300;

    /**
     * Reports whether Custd signed this body recently. False for anything malformed.
     *
     * @param string $secret The webhook's signing secret, or the environment's job signing secret.
     * @param string|null $header The signature header exactly as received.
     * @param string $body The raw request body, before any JSON parsing.
     * @param int $toleranceSeconds How far the signed time may be from now, either way.
     * @param int|null $nowUnix Current Unix timestamp in seconds, for tests.
     * @param string|null $previousSecret Optional previous job signing secret during key rotation.
     * @param string|null $previousHeader Optional X-Custd-Job-Signature-Previous header during key rotation.
     */
    public static function verify(
        #[\SensitiveParameter] string $secret,
        ?string $header,
        string $body,
        int $toleranceSeconds = self::DEFAULT_TOLERANCE_SECONDS,
        ?int $nowUnix = null,
        #[\SensitiveParameter] ?string $previousSecret = null,
        ?string $previousHeader = null,
    ): bool {
        if ($toleranceSeconds < 0) {
            return false;
        }
        $now = $nowUnix ?? time();
        $secrets = [];
        if ($secret !== '') {
            $secrets[] = $secret;
        }
        if ($previousSecret !== null && $previousSecret !== '') {
            $secrets[] = $previousSecret;
        }
        if ($secrets === []) {
            return false;
        }
        $headers = [$header];
        if ($previousHeader !== null && $previousHeader !== '') {
            $headers[] = $previousHeader;
        }
        foreach ($headers as $candidateHeader) {
            foreach ($secrets as $candidateSecret) {
                if (self::verifyOne($candidateSecret, $candidateHeader, $body, $toleranceSeconds, $now)) {
                    return true;
                }
            }
        }

        return false;
    }

    private static function verifyOne(
        #[\SensitiveParameter] string $secret,
        ?string $header,
        string $body,
        int $toleranceSeconds,
        int $nowUnix,
    ): bool {
        if ($secret === '' || preg_match('/\At=(\d{1,15}),v1=([0-9a-f]{64})\z/', $header ?? '', $match) !== 1) {
            return false;
        }
        if (abs($nowUnix - (int) $match[1]) > $toleranceSeconds) {
            return false;
        }

        return hash_equals(hash_hmac('sha256', $match[1] . '.' . $body, $secret), $match[2]);
    }
}
