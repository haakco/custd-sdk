<?php

declare(strict_types=1);

namespace HaakCo\Custd\ErrorTracking;

/**
 * A report that Custd gave no answer to, or answered with 429 or 5xx. PHP has no safe place to wait in a request, so the
 * SDK never sends it again by itself: put it on a queue, and call Client::resend after delaySeconds.
 *
 * It holds the event as it was sent, with the same ID, so Custd knows a report that it already has. It does not hold the
 * Site key. contract-fixtures/error-resend.json has the rule for every SDK.
 */
final readonly class Resend
{
    private const WAITS_SECONDS = [2, 10, 30];

    private const JITTER = 0.2;

    private const MAX_RETRY_AFTER_SECONDS = 60;

    /**
     * @param string $event The event as JSON.
     * @param int $resends How often it was sent again before this.
     */
    public function __construct(
        public string $eventId,
        public string $event,
        public int $resends,
        public int $delaySeconds,
    ) {
    }

    /**
     * How long to wait before the next try, or null to give up.
     *
     * @param null|int $status Null when no answer came.
     * @param float $chance From 0 to 1.
     */
    public static function waitSeconds(int $resends, ?int $status, ?string $retryAfter, float $chance): ?float
    {
        $isTemporary = $status === null || $status === 429 || $status >= 500;
        $header = trim($retryAfter ?? '');
        $serverWait = preg_match('/^[0-9]+$/D', $header) === 1 ? (float) $header : 0.0;
        if (! $isTemporary || ! isset(self::WAITS_SECONDS[$resends]) || $serverWait > self::MAX_RETRY_AFTER_SECONDS) {
            return null;
        }

        return max(self::WAITS_SECONDS[$resends], $serverWait) * (1 + self::JITTER * $chance);
    }
}
