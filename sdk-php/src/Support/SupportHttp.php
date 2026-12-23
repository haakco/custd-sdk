<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Admin\AdminProblemException;
use HaakCo\Custd\Admin\ApiHttp;
use HaakCo\Custd\Admin\StreamedDownload;
use HaakCo\Custd\Fields;
use HaakCo\Custd\Problem;

/**
 * Internal Support HTTP transport wrapper translating HTTP/transport failures into SupportException.
 *
 * @internal
 */
final class SupportHttp
{
    private readonly ApiHttp $http;

    /** @param string|callable():string $token Bearer token, or a provider run per request. */
    public function __construct(string $baseUrl, string|callable $token, ?callable $transport = null)
    {
        $this->http = new ApiHttp($baseUrl, $token, $transport);
    }

    /**
     * @param array<string, string|int|float|bool|list<string>|null> $query
     * @param array<string, mixed>|null $body
     * @param array<string, string|null> $headers
     */
    public function object(
        string $method,
        string $path,
        array $query = [],
        ?array $body = null,
        ?string $idempotencyKey = null,
        array $headers = [],
    ): \stdClass {
        $encoded = $body === null ? null : json_encode($body === [] ? new \stdClass() : $body, JSON_THROW_ON_ERROR);
        if ($encoded !== null) {
            $headers['Content-Type'] = 'application/json';
        }
        $resp = $this->exchangeChecked($method, ApiHttp::withQuery($path, $query), $encoded, $idempotencyKey, $headers);
        $decoded = json_decode($resp['body'], false, 512, JSON_THROW_ON_ERROR);

        return Fields::jsonObject($decoded, "{$method} {$path} response");
    }

    /**
     * @param array<string, string|int|float|bool|list<string>|null> $query
     * @param array<string, mixed>|null $body
     * @param array<string, string|null> $headers
     */
    public function none(
        string $method,
        string $path,
        array $query = [],
        ?array $body = null,
        ?string $idempotencyKey = null,
        array $headers = [],
    ): void {
        $encoded = $body === null ? null : json_encode($body === [] ? new \stdClass() : $body, JSON_THROW_ON_ERROR);
        if ($encoded !== null) {
            $headers['Content-Type'] = 'application/json';
        }
        $this->exchangeChecked($method, ApiHttp::withQuery($path, $query), $encoded, $idempotencyKey, $headers);
    }

    /**
     * @param array<string, string|null> $headers
     */
    public function rawObject(
        string $method,
        string $path,
        string $body,
        array $headers,
    ): \stdClass {
        $resp = $this->exchangeChecked($method, $path, $body, null, $headers);
        $decoded = json_decode($resp['body'], false, 512, JSON_THROW_ON_ERROR);

        return Fields::jsonObject($decoded, "{$method} {$path} response");
    }

    /**
     * @param array<string, string|null> $headers
     */
    public function rawBytes(string $method, string $path, array $headers = []): string
    {
        return $this->exchangeChecked($method, $path, null, null, $headers)['body'];
    }

    /**
     * Stream a file answer into `$sink`, reporting a refusal or a broken download as a SupportException.
     *
     * @param resource $sink A writable stream.
     */
    public function download(string $path, mixed $sink): StreamedDownload
    {
        try {
            return $this->http->download($path, $sink);
        } catch (AdminProblemException $e) {
            throw new SupportException(
                status: $e->status,
                problemCode: $e->problem->code !== '' ? $e->problem->code : 'request_failed',
                detail: $e->problem->detail !== '' ? $e->problem->detail : $e->problem->title,
                unavailable: $e->status >= 500 || $e->problem->code === SupportException::CODE_UNAVAILABLE,
                problem: $e->problem,
                previous: $e,
            );
        } catch (\RuntimeException $e) {
            throw self::unavailable($e);
        }
    }

    /** Download a file with no limit on how long the whole transfer takes, and return its bytes. */
    public function downloadBytes(string $path): string
    {
        $sink = fopen('php://temp', 'w+b');
        if ($sink === false) {
            throw new \RuntimeException('custd support: could not open a temporary download file');
        }
        try {
            $this->download($path, $sink);
            rewind($sink);

            return (string) stream_get_contents($sink);
        } finally {
            fclose($sink);
        }
    }

    private static function unavailable(\Throwable $cause): SupportException
    {
        return new SupportException(
            status: null,
            problemCode: SupportException::CODE_UNAVAILABLE,
            detail: $cause->getMessage() !== '' ? $cause->getMessage() : 'support service unavailable',
            unavailable: true,
            previous: $cause,
        );
    }

    /**
     * @param array<string, string|null> $headers
     * @return array{status:int, body:string, headers:array<string, string>}
     */
    private function exchangeChecked(
        string $method,
        string $target,
        ?string $body,
        ?string $idempotencyKey,
        array $headers,
    ): array {
        $headers = ApiHttp::given($headers);
        if ($idempotencyKey !== null && trim($idempotencyKey) !== '') {
            $headers['Idempotency-Key'] = trim($idempotencyKey);
        }
        try {
            $resp = $this->http->exchange($method, $target, $body, $headers);
        } catch (\Throwable $e) {
            throw self::unavailable($e);
        }

        if ($resp['status'] >= 200 && $resp['status'] < 300) {
            return $resp;
        }

        throw self::buildException($resp['status'], $resp['body'], $resp['headers']);
    }

    /** @param array<string, string> $headers */
    private static function buildException(int $status, string $body, array $headers): SupportException
    {
        $problem = Problem::parse($body);
        $code = $problem !== null && $problem->code !== ''
            ? $problem->code
            : ($status >= 500 ? SupportException::CODE_UNAVAILABLE : 'request_failed');
        $detail = $problem !== null && $problem->detail !== ''
            ? $problem->detail
            : ($problem !== null && $problem->title !== '' ? $problem->title : "HTTP {$status}");
        $unavailable = $status >= 500 || $code === SupportException::CODE_UNAVAILABLE;

        $retryAfterSeconds = null;
        foreach ($headers as $k => $v) {
            if (strtolower($k) === 'retry-after' && ctype_digit(trim($v))) {
                $val = (int) trim($v);
                if ($val > 0) {
                    $retryAfterSeconds = $val;
                }
                break;
            }
        }

        $currentLastSequence = null;
        $newerMessages = [];
        if ($code === SupportException::CODE_TICKET_CHANGED && trim($body) !== '') {
            $decoded = json_decode($body, false);
            if ($decoded instanceof \stdClass) {
                $currentLastSequence = Fields::optionalInteger($decoded, 'currentLastSequence');
                $rawNewer = Fields::optionalObjects($decoded, 'newerMessages') ?? [];
                $newerMessages = array_map(StaffMessage::fromPayload(...), $rawNewer);
            }
        }

        return new SupportException(
            status: $status,
            problemCode: $code,
            detail: $detail,
            unavailable: $unavailable,
            problem: $problem,
            retryAfterSeconds: $retryAfterSeconds,
            currentLastSequence: $currentLastSequence,
            newerMessages: $newerMessages,
        );
    }
}
