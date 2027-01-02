<?php

declare(strict_types=1);

namespace HaakCo\Custd;

/** Reads the visitor's address of a request Custd passed to a hosted app. */
final class CustdVisitorAddress
{
    /** Carries the visitor's address, signed by Custd. */
    public const HEADER = 'X-Custd-Visitor-Address';
    public const PUBLIC_KEY_ENV = 'CUSTD_VISITOR_PUBLIC_KEY';
    public const TRUSTED_PROXY_CIDRS_ENV = 'CUSTD_TRUSTED_PROXY_CIDRS';
    public const DEFAULT_TOLERANCE_SECONDS = 300;

    private const SIGNATURE_CONTEXT = 'custd-visitor-address-v1';
    private const HEADER_PATTERN = '/\At=(\d{1,15}),ip=([0-9a-fA-F:.]{2,45}),v1=([0-9a-f]{128})\z/';

    /**
     * The visitor's address when Custd signed it for this environment recently. Null for anything else,
     * including a missing or malformed value.
     *
     * @param string|null $publicKey The app's CUSTD_VISITOR_PUBLIC_KEY.
     * @param string|null $environmentId The app's CUSTD_ENVIRONMENT_ID.
     * @param string|null $header The X-Custd-Visitor-Address header exactly as received.
     * @param int $toleranceSeconds How far the signed time may be from now, either way.
     * @param int|null $nowUnix Current Unix timestamp in seconds, for tests.
     */
    public static function verify(
        ?string $publicKey,
        ?string $environmentId,
        ?string $header,
        int $toleranceSeconds = self::DEFAULT_TOLERANCE_SECONDS,
        ?int $nowUnix = null,
    ): ?string {
        $key = base64_decode($publicKey ?? '', true);
        if (
            $key === false
            || strlen($key) !== SODIUM_CRYPTO_SIGN_PUBLICKEYBYTES
            || ($environmentId ?? '') === ''
            || preg_match(self::HEADER_PATTERN, $header ?? '', $match) !== 1
        ) {
            return null;
        }
        [, $signedAt, $address, $signature] = $match;
        if (abs(($nowUnix ?? time()) - (int) $signedAt) > $toleranceSeconds) {
            return null;
        }
        $message = implode("\n", [self::SIGNATURE_CONTEXT, $environmentId, $signedAt, $address]);
        $raw = sodium_hex2bin($signature);

        return $raw !== '' && sodium_crypto_sign_verify_detached($raw, $message, $key) ? $address : null;
    }

    /**
     * The visitor's address from X-Forwarded-For: the last entry that is not one of the platform's proxies
     * (CUSTD_TRUSTED_PROXY_CIDRS: comma-separated ranges or addresses). Entries before it are the caller's own
     * claim and are ignored. Null when there is no such entry, or when an entry or a range cannot be read.
     */
    public static function forwarded(?string $forwardedFor, ?string $trustedProxyCidrs): ?string
    {
        $trusted = self::ranges($trustedProxyCidrs ?? '');
        if ($trusted === null) {
            return null;
        }
        foreach (array_reverse(explode(',', $forwardedFor ?? '')) as $entry) {
            $text = trim($entry);
            $address = self::pack($text);
            if ($address === null) {
                return null;
            }
            if (array_filter($trusted, fn (array $range): bool => self::contains($range, $address)) === []) {
                return $text;
            }
        }

        return null;
    }

    /** @return list<array{string, int}>|null Each range as its packed network address and prefix length. */
    private static function ranges(string $list): ?array
    {
        $ranges = [];
        foreach (array_filter(array_map(trim(...), explode(',', $list))) as $entry) {
            [$network, $prefix] = array_pad(explode('/', $entry, 2), 2, null);
            $packed = self::pack($network);
            if ($packed === null) {
                return null;
            }
            $widest = strlen($packed) * 8;
            $bits = $prefix ?? (string) $widest;
            if (preg_match('/\A\d{1,3}\z/', $bits) !== 1 || (int) $bits > $widest) {
                return null;
            }
            $ranges[] = [$packed, (int) $bits];
        }

        return $ranges;
    }

    private static function pack(string $address): ?string
    {
        return filter_var($address, FILTER_VALIDATE_IP) === false ? null : (inet_pton($address) ?: null);
    }

    /** @param array{string, int} $range */
    private static function contains(array $range, string $address): bool
    {
        [$network, $bits] = $range;
        if (strlen($network) !== strlen($address)) {
            return false;
        }
        $bytes = intdiv($bits, 8);
        if (substr($network, 0, $bytes) !== substr($address, 0, $bytes)) {
            return false;
        }
        $rest = $bits % 8;
        if ($rest === 0) {
            return true;
        }
        $mask = 0xFF << (8 - $rest) & 0xFF;

        return (ord($network[$bytes]) & $mask) === (ord($address[$bytes]) & $mask);
    }
}
