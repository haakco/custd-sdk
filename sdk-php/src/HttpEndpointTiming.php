<?php

declare(strict_types=1);

namespace HaakCo\Custd;

/** Builds and validates privacy-safe http-endpoint-timing (1.0.0) events. */
final class HttpEndpointTiming
{
    public const EVENT_TYPE_SLUG = 'http-endpoint-timing';

    public const SCHEMA_VERSION = '1.0.0';

    public const MAX_SERVICE_LENGTH = 100;

    public const MAX_ROUTE_LENGTH = 256;

    public const MAX_OCCURRED_AT_LENGTH = 40;

    /** @var list<string> */
    public const METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'];

    /** @var list<string> */
    public const STATUS_CLASSES = ['1xx', '2xx', '3xx', '4xx', '5xx', 'other'];

    public static function statusClassFromCode(int $statusCode): string
    {
        if ($statusCode >= 100 && $statusCode <= 199) {
            return '1xx';
        }
        if ($statusCode >= 200 && $statusCode <= 299) {
            return '2xx';
        }
        if ($statusCode >= 300 && $statusCode <= 399) {
            return '3xx';
        }
        if ($statusCode >= 400 && $statusCode <= 499) {
            return '4xx';
        }
        if ($statusCode >= 500 && $statusCode <= 599) {
            return '5xx';
        }

        return 'other';
    }

    public static function sanitizeRoute(string $route): string
    {
        $trimmed = trim($route);
        if ($trimmed === '') {
            throw new \InvalidArgumentException('custd: http endpoint timing route is required');
        }
        if (str_contains($trimmed, '://')) {
            throw new \InvalidArgumentException(
                'custd: http endpoint timing route must be a bounded route template, not a full URL',
            );
        }

        $queryPos = strpos($trimmed, '?');
        $hashPos = strpos($trimmed, '#');
        $cutPos = null;
        if ($queryPos !== false && $hashPos !== false) {
            $cutPos = min($queryPos, $hashPos);
        } elseif ($queryPos !== false) {
            $cutPos = $queryPos;
        } elseif ($hashPos !== false) {
            $cutPos = $hashPos;
        }

        $stripped = trim($cutPos !== null ? substr($trimmed, 0, $cutPos) : $trimmed);
        if ($stripped === '') {
            throw new \InvalidArgumentException(
                'custd: http endpoint timing route is empty after stripping query/fragment',
            );
        }

        return mb_substr($stripped, 0, self::MAX_ROUTE_LENGTH, 'UTF-8');
    }

    /**
     * @param array<string, mixed> $input
     * @return array<string, mixed>
     */
    public static function createEvent(array $input): array
    {
        $companySlug = trim((string) ($input['companySlug'] ?? ''));
        if ($companySlug === '') {
            throw new \InvalidArgumentException('custd: http endpoint timing companySlug is required');
        }

        $service = trim((string) ($input['service'] ?? ''));
        if ($service === '') {
            throw new \InvalidArgumentException('custd: http endpoint timing service is required');
        }
        if (mb_strlen($service, 'UTF-8') > self::MAX_SERVICE_LENGTH) {
            throw new \InvalidArgumentException(
                'custd: http endpoint timing service exceeds ' . self::MAX_SERVICE_LENGTH . ' characters',
            );
        }

        $method = self::normalizeMethod((string) ($input['method'] ?? ''));
        $route = self::sanitizeRoute((string) ($input['route'] ?? ''));
        $statusClass = self::normalizeStatusClass(
            isset($input['statusClass']) ? (string) $input['statusClass'] : null,
            array_key_exists('statusCode', $input) && $input['statusCode'] !== null
                ? self::requireInt($input['statusCode'], 'statusCode', allowNegative: true)
                : null,
        );
        if (!array_key_exists('durationMs', $input)) {
            throw new \InvalidArgumentException('custd: http endpoint timing durationMs is required');
        }
        $durationMs = self::requireInt($input['durationMs'], 'durationMs');

        $payload = [
            'service' => $service,
            'method' => $method,
            'route' => $route,
            'statusClass' => $statusClass,
            'durationMs' => $durationMs,
        ];

        foreach (['dbQueries', 'dbDurationMs', 'slowestQueryMs'] as $field) {
            if (array_key_exists($field, $input) && $input[$field] !== null) {
                $payload[$field] = self::requireInt($input[$field], $field);
            }
        }

        $occurredAt = trim((string) ($input['occurredAt'] ?? ''));
        if ($occurredAt !== '') {
            if (mb_strlen($occurredAt, 'UTF-8') > self::MAX_OCCURRED_AT_LENGTH) {
                throw new \InvalidArgumentException(
                    'custd: http endpoint timing occurredAt exceeds ' . self::MAX_OCCURRED_AT_LENGTH . ' characters',
                );
            }
            $payload['occurredAt'] = $occurredAt;
        }

        $event = [
            'eventUuid' => self::uuidV4(),
            'eventTypeSlug' => self::EVENT_TYPE_SLUG,
            'schemaVersion' => self::SCHEMA_VERSION,
            'timestamp' => $occurredAt !== '' ? $occurredAt : gmdate('Y-m-d\TH:i:s\Z'),
            'sessionId' => self::uuidV4(),
            'anonymousId' => self::uuidV4(),
            'companySlug' => $companySlug,
            'context' => ['device' => ['type' => 'server']],
            'payload' => $payload,
        ];

        $environment = trim((string) ($input['environment'] ?? ''));
        if ($environment !== '') {
            $event['environment'] = $environment;
        }

        CustdClient::validateEvent($event);

        return $event;
    }

    private static function normalizeMethod(string $method): string
    {
        $normalized = strtoupper(trim($method));
        if (!in_array($normalized, self::METHODS, true)) {
            throw new \InvalidArgumentException("custd: unsupported http endpoint timing method '{$method}'");
        }

        return $normalized;
    }

    private static function normalizeStatusClass(?string $statusClass, ?int $statusCode): string
    {
        if ($statusClass !== null && trim($statusClass) !== '') {
            $trimmed = trim($statusClass);
            if (!in_array($trimmed, self::STATUS_CLASSES, true)) {
                throw new \InvalidArgumentException(
                    "custd: invalid http endpoint timing statusClass '{$statusClass}'",
                );
            }

            return $trimmed;
        }

        if ($statusCode === null) {
            throw new \InvalidArgumentException('custd: http endpoint timing requires statusCode or statusClass');
        }

        return self::statusClassFromCode($statusCode);
    }

    private static function requireInt(mixed $value, string $field, bool $allowNegative = false): int
    {
        if (!is_int($value)) {
            throw new \InvalidArgumentException("custd: http endpoint timing {$field} must be an integer");
        }
        if (!$allowNegative && $value < 0) {
            throw new \InvalidArgumentException("custd: http endpoint timing {$field} must be >= 0");
        }

        return $value;
    }

    private static function uuidV4(): string
    {
        $bytes = random_bytes(16);
        $bytes[6] = chr((ord($bytes[6]) & 0x0f) | 0x40);
        $bytes[8] = chr((ord($bytes[8]) & 0x3f) | 0x80);

        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($bytes), 4));
    }
}
