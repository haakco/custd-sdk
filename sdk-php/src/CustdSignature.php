<?php

declare(strict_types=1);

namespace HaakCo\Custd;

/** Checks the signature Custd puts on webhook deliveries and durable job calls. */
final class CustdSignature
{
    public const WEBHOOK_HEADER = 'X-Custd-Webhook-Signature';
    public const JOB_HEADER = 'X-Custd-Job-Signature';
    public const JOB_PREVIOUS_HEADER = 'X-Custd-Job-Signature-Previous';
    public const WORKFLOW_HEADER = 'X-Custd-Workflow-Signature';
    public const WORKFLOW_PREVIOUS_HEADER = 'X-Custd-Workflow-Signature-Previous';
    public const NOTIFICATION_HEADER = 'X-Custd-Signature';
    public const NOTIFICATION_TIMESTAMP_HEADER = 'X-Custd-Timestamp';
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
        foreach ([$header, $previousHeader] as $candidate) {
            if (
                preg_match('/\At=(\d{1,15}),v1=([0-9a-f]{64})\z/', $candidate ?? '', $match) === 1
                && self::isSigned([$secret, $previousSecret ?? ''], $match[1], $match[2], $body, $toleranceSeconds, $nowUnix)
            ) {
                return true;
            }
        }

        return false;
    }

    /**
     * Reports whether Custd signed this alert or app notification webhook recently. False for anything malformed.
     *
     * @param string $secret The webhook's signing secret.
     * @param string|null $header The X-Custd-Signature header exactly as received.
     * @param string|null $timestamp The X-Custd-Timestamp header exactly as received.
     * @param string $body The raw request body, before any JSON parsing.
     * @param int $toleranceSeconds How far the signed time may be from now, either way.
     * @param int|null $nowUnix Current Unix timestamp in seconds, for tests.
     */
    public static function verifyNotification(
        #[\SensitiveParameter] string $secret,
        ?string $header,
        ?string $timestamp,
        string $body,
        int $toleranceSeconds = self::DEFAULT_TOLERANCE_SECONDS,
        ?int $nowUnix = null,
    ): bool {
        return preg_match('/\Av1=([0-9a-f]{64})\z/', $header ?? '', $match) === 1
            && preg_match('/\A\d{1,15}\z/', $timestamp ?? '', $time) === 1
            && self::isSigned([$secret], $time[0], $match[1], $body, $toleranceSeconds, $nowUnix);
    }

    /**
     * What every Custd signature is checked against, whichever headers carry it.
     *
     * @param list<string> $secrets
     */
    private static function isSigned(
        #[\SensitiveParameter] array $secrets,
        string $signedAt,
        string $signature,
        string $body,
        int $toleranceSeconds,
        ?int $nowUnix,
    ): bool {
        if (abs(($nowUnix ?? time()) - (int) $signedAt) > $toleranceSeconds) {
            return false;
        }
        foreach ($secrets as $secret) {
            if ($secret !== '' && hash_equals(hash_hmac('sha256', $signedAt . '.' . $body, $secret), $signature)) {
                return true;
            }
        }

        return false;
    }
}
