<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Fields;

/**
 * ApiHttp sends the typed requests of the operator clients: the path is the whole route, the
 * query drops unset values and a list repeats its name, and a JSON object answer is decoded
 * shape-preserving for the response DTO.
 *
 * @internal
 */
final class ApiHttp
{
    /** @var callable|null */
    private $transport;

    /** @var string|callable():string Bearer token, or a provider run per request. */
    private readonly mixed $token;

    public function __construct(
        private readonly string $baseUrl,
        string|callable $token,
        ?callable $transport = null,
    ) {
        $this->token = $token;
        $this->transport = $transport;
    }

    /**
     * Send a request whose answer is a JSON object.
     *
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
        ?float $timeoutSeconds = null,
    ): \stdClass {
        return Fields::jsonObject(
            $this->structured($method, $path, $query, $body, $idempotencyKey, $headers, $timeoutSeconds),
            "{$method} {$path} response",
        );
    }

    /**
     * Send a request whose answer carries nothing the caller reads (204 No Content).
     *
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
        $this->structured($method, $path, $query, $body, $idempotencyKey, $headers);
    }

    /**
     * Send a request and return its shape-preserving decoded answer: null when empty, a stdClass
     * for an object and a list for an array.
     *
     * @param array<string, string|int|float|bool|list<string>|null> $query
     * @param array<string, mixed>|null $body
     * @param array<string, string|null> $headers
     */
    public function structured(
        string $method,
        string $path,
        array $query = [],
        ?array $body = null,
        ?string $idempotencyKey = null,
        array $headers = [],
        ?float $timeoutSeconds = null,
    ): mixed {
        $target = self::withQuery($path, $query);
        $headers = self::given($headers);
        if ($body === []) {
            // A request whose optional fields are all unset is the empty JSON object; an array would encode as [].
            return Http::requestRaw($this->baseUrl, $this->token, $this->transport, $method, $target, '{}', 'application/json', '', $idempotencyKey, null, $headers, $timeoutSeconds);
        }

        return Http::requestStructured($this->baseUrl, $this->token, $this->transport, $method, $target, $body, '', $idempotencyKey, null, $headers, $timeoutSeconds);
    }

    /**
     * Send a request whose answer is a JSON list of objects.
     *
     * @param array<string, string|int|float|bool|list<string>|null> $query
     * @return list<\stdClass>
     */
    public function list(string $method, string $path, array $query = []): array
    {
        $answer = (object) ['response' => $this->structured($method, $path, $query)];

        return Fields::objects($answer, 'response');
    }

    /**
     * The headers that have a value.
     *
     * @param array<string, string|null> $headers
     * @return array<string, string>
     */
    public static function given(array $headers): array
    {
        return array_filter(array_map(static fn (?string $value): string => trim($value ?? ''), $headers), static fn (string $value): bool => $value !== '');
    }

    /** Send a request whose answer is a file, and return its bytes. */
    public function bytes(string $method, string $path): string
    {
        return Http::successBody($this->exchange($method, $path, null, [])) ?? '';
    }

    /**
     * Stream a file answer into `$sink` as it arrives; see {@see Http::streamRequest}.
     *
     * @param resource $sink A writable stream.
     */
    public function download(string $path, mixed $sink): StreamedDownload
    {
        return Http::streamRequest($this->baseUrl, $this->token, $this->transport, 'GET', $path, $sink, '');
    }

    /**
     * Send a raw body (such as binary file bytes) and decode its JSON object answer.
     *
     * @param array<string, string|int|float|bool|list<string>|null> $query
     * @param array<string, string> $headers
     */
    public function rawObject(
        string $method,
        string $path,
        array $query,
        string $body,
        string $contentType,
        ?string $idempotencyKey = null,
        array $headers = [],
    ): \stdClass {
        $target = self::withQuery($path, $query);

        return Fields::jsonObject(
            Http::requestRaw(
                $this->baseUrl,
                $this->token,
                $this->transport,
                $method,
                $target,
                $body,
                $contentType,
                '',
                $idempotencyKey,
                null,
                $headers,
            ),
            "{$method} {$path} response",
        );
    }

    /**
     * Send a raw body or read an attachment while retaining its status and headers.
     *
     * @param array<string, string> $headers
     * @return array{status:int, body:string, headers:array<string, string>}
     */
    public function exchange(string $method, string $path, ?string $body, array $headers): array
    {
        return Http::exchange($this->token, $this->transport, $method, rtrim($this->baseUrl, '/') . $path, $body, $headers);
    }

    /**
     * Send an unauthenticated request (for signed grant URLs) while retaining its status and headers.
     *
     * @param array<string, string|int|float|bool|list<string>|null> $query
     * @param array<string, string> $headers
     * @return array{status:int, body:string, headers:array<string, string>}
     */
    public function exchangeAnonymous(string $method, string $path, array $query = [], array $headers = []): array
    {
        $target = self::withQuery($path, $query);

        return Http::exchange('', $this->transport, $method, rtrim($this->baseUrl, '/') . $target, null, $headers);
    }

    /**
     * withQuery encodes the query in order; a list value repeats its name and a boolean is
     * true or false.
     *
     * @param array<string, string|int|float|bool|list<string>|null> $query
     */
    public static function withQuery(string $path, array $query): string
    {
        $pairs = [];
        foreach ($query as $name => $values) {
            foreach (is_array($values) ? $values : [$values] as $value) {
                if ($value === null || $value === '') {
                    continue;
                }
                $text = is_bool($value) ? ($value ? 'true' : 'false') : (string) $value;
                $pairs[] = rawurlencode($name) . '=' . rawurlencode($text);
            }
        }

        return $pairs === [] ? $path : $path . '?' . implode('&', $pairs);
    }
}
