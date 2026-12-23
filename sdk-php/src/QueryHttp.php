<?php

declare(strict_types=1);

namespace HaakCo\Custd;

use HaakCo\Custd\Admin\ApiHttp;

/**
 * QueryHttp sends the analytics and reporting calls. Their refusals say whether a retry can help.
 *
 * @internal
 */
final class QueryHttp
{
    /** @var callable|null */
    private $transport;

    /** @param class-string<Analytics\RequestException|Reporting\RequestException> $exception */
    public function __construct(
        private readonly string $baseUrl,
        #[\SensitiveParameter] private readonly string $token,
        ?callable $transport,
        private readonly string $name,
        private readonly string $exception,
    ) {
        $this->transport = $transport;
    }

    /**
     * @param array<string, string|int|float|bool|list<string>|null> $query
     * @param array<string, mixed>|string|null $body A string is JSON that is already encoded.
     */
    public function object(string $method, string $path, array $query = [], array|string|null $body = null): \stdClass
    {
        $answer = $this->bytes($method, ApiHttp::withQuery($path, $query), $body === [] ? '{}' : $body);

        return Fields::jsonObject($answer === '' ? null : json_decode($answer, false, flags: JSON_THROW_ON_ERROR), "{$this->name} response");
    }

    /** @param array<string, mixed>|string|null $body */
    public function bytes(string $method, string $path, array|string|null $body = null): string
    {
        if ($this->transport === null) {
            throw new \RuntimeException("custd: {$this->name} requires an admin_http_client transport");
        }
        try {
            $response = ($this->transport)($method, $this->baseUrl . $path, $body, $this->token);
        } catch (Analytics\RequestException|Reporting\RequestException $error) {
            throw $error;
        } catch (\Throwable $error) {
            throw new $this->exception("custd: {$this->name} transport unavailable", null, 'transport_unavailable', 'bounded', null, $error);
        }
        MetadataRecorder::capture($response['headers'] ?? null);
        $status = (int) ($response['status'] ?? 0);
        $answer = (string) ($response['body'] ?? '');
        if ($status >= 400) {
            throw $this->refusal($status, $answer);
        }

        return $status === 204 ? '' : $answer;
    }

    private function refusal(int $status, string $body): Analytics\RequestException|Reporting\RequestException
    {
        $decoded = json_decode($body, true);
        $problem = is_array($decoded) ? $decoded : [];
        $retryability = in_array($problem['retryability'] ?? null, ['none', 'bounded'], true)
            ? $problem['retryability']
            : ($status === 429 || $status >= 500 ? 'bounded' : 'none');

        return new $this->exception(
            is_string($problem['detail'] ?? null) ? $problem['detail'] : "custd: {$this->name} request failed with status {$status}",
            $status,
            is_string($problem['code'] ?? null) ? $problem['code'] : null,
            $retryability,
            is_array($problem['nextAction'] ?? null) ? $problem['nextAction'] : null,
            null,
            Problem::fromArray($problem),
        );
    }
}
