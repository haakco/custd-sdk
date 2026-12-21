<?php

declare(strict_types=1);

namespace HaakCo\Custd\ErrorTracking;

use HaakCo\Custd\CustdClient;

/** Native bounded error capture with a refilling 20-event burst bucket. No global scope or retry queue. */
final class Client
{
    private const MAX_CAPTURES = 20.0;

    private const MAX_CONCURRENT = 4;

    private float $tokens = self::MAX_CAPTURES;

    private int $concurrent = 0;

    private float $lastRefill;

    /** @param null|callable(DeliveryRequest):int $transport Returns an HTTP status; throws on transport failure. */
    public function __construct(private readonly Config $config, private readonly mixed $transport = null)
    {
        $this->lastRefill = $this->now();
    }

    /**
     * Build a client using CUSTD_ERROR_WRITE_KEY and CUSTD_API_URL defaults.
     *
     * @param null|callable(DeliveryRequest):int $transport
     * @param null|array<string, null|false|string> $env
     * @param null|\Closure():float $clock
     */
    public static function fromEnv(
        ?string $baseUrl = null,
        ?string $writeKey = null,
        ?string $environment = null,
        ?string $release = null,
        ?string $repoRoot = null,
        int $refillPerMinute = 20,
        ?\Closure $clock = null,
        bool $includeErrorMessage = false,
        ?callable $transport = null,
        ?array $env = null,
    ): self {
        return new self(
            Config::fromEnv($baseUrl, $writeKey, $environment, $release, $repoRoot, $refillPerMinute, $clock, $includeErrorMessage, $env),
            $transport,
        );
    }

    /** Pure lowercase SHA-256 hex digest of a trimmed non-empty user key. */
    public static function hashUserKey(string $key): string
    {
        $trimmed = trim($key);
        if ($trimmed === '') {
            throw new \InvalidArgumentException('custd: user key must not be empty');
        }

        return hash('sha256', $trimmed);
    }

    private function now(): float
    {
        return $this->config->clock !== null ? ($this->config->clock)() : microtime(true);
    }

    private function tryAcquire(): bool
    {
        if ($this->concurrent >= self::MAX_CONCURRENT) {
            return false;
        }
        $current = $this->now();
        $elapsed = max(0.0, $current - $this->lastRefill);
        $this->lastRefill = $current;
        $ratePerSecond = max(0, $this->config->refillPerMinute) / 60.0;
        $this->tokens = min(self::MAX_CAPTURES, $this->tokens + $elapsed * $ratePerSecond);
        if ($this->tokens < 1.0) {
            return false;
        }
        $this->tokens -= 1.0;
        $this->concurrent++;

        return true;
    }

    public function captureException(CaptureRequest $request): CaptureResult
    {
        if (! self::validOptionalUserKeyHash($request->userKeyHash)) {
            return new CaptureResult(CaptureOutcome::Rejected);
        }
        $extraFields = [];
        if ($this->config->includeErrorMessage) {
            $scrubbed = self::scrubErrorMessage($request->error->getMessage());
            if ($scrubbed !== '') {
                $extraFields['message'] = $scrubbed;
            }
        }

        return $this->deliver(
            'php',
            $this->config->release,
            $request->correlationId,
            self::exceptions($request, $this->config->repoRoot, $this->config->includeErrorMessage),
            null,
            $extraFields,
            $request->userKeyHash,
        );
    }

    /**
     * Send an exception-less diagnostic message matching Custd's error-occurred schema.
     *
     * @param array<string, string> $tags
     * @param array<string, array<string, mixed>> $contexts
     * @param list<array<string, mixed>> $breadcrumbs
     * @param array<string, mixed> $extra
     */
    public function captureMessage(
        string $message,
        string $level = 'info',
        ?string $correlationId = null,
        ?string $traceId = null,
        ?string $spanId = null,
        ?string $commit = null,
        array $tags = [],
        array $contexts = [],
        array $breadcrumbs = [],
        array $extra = [],
        ?string $userKeyHash = null,
    ): CaptureResult {
        if (! $this->config->includeErrorMessage || $message === '' || ! self::validOptionalUserKeyHash($userKeyHash)) {
            return new CaptureResult(CaptureOutcome::Rejected);
        }
        $scrubbed = self::scrubErrorMessage($message);
        if ($scrubbed === '') {
            return new CaptureResult(CaptureOutcome::Rejected);
        }
        if ($commit !== null && preg_match('/^[0-9a-f]{7,40}$/iD', $commit) === 1) {
            $tags['commit'] = $commit;
        }
        if ($traceId !== null && preg_match('/^[0-9a-f]{32}$/D', $traceId) === 1) {
            $trace = ['trace_id' => $traceId];
            if ($spanId !== null && preg_match('/^[0-9a-f]{16}$/D', $spanId) === 1) {
                $trace['span_id'] = $spanId;
            }
            $contexts['trace'] = [...($contexts['trace'] ?? []), ...$trace];
        }
        $fields = ['level' => $level, 'message' => $scrubbed];
        if ($tags !== []) {
            $fields['tags'] = $tags;
        }
        if ($contexts !== []) {
            $fields['contexts'] = $contexts;
        }
        if ($breadcrumbs !== []) {
            $fields['breadcrumbs'] = ['values' => $breadcrumbs];
        }
        if ($extra !== []) {
            $fields['extra'] = $extra;
        }

        return $this->deliver('php', $this->config->release, $correlationId, [], null, $fields, $userKeyHash);
    }

    /**
     * Relay one event an application formatted with the JavaScript SDK's createErrorCaptureEvent.
     * The environment and Site key are this client's own; its release replaces the event's when set.
     */
    public function captureEvent(CaptureEvent $event): CaptureResult
    {
        $frames = array_map(
            static function (CaptureFrame $frame): array {
                $out = ['filename' => $frame->filename, 'lineno' => $frame->lineno];
                if ($frame->colno !== null) {
                    $out['colno'] = $frame->colno;
                }
                if ($frame->function !== null) {
                    $out['function'] = $frame->function;
                }

                return $out;
            },
            $event->frames,
        );
        $exception = ['type' => $event->exceptionType, 'mechanism' => ['handled' => $event->mode === CaptureMode::Handled], 'stacktrace' => ['frames' => $frames]];

        return $this->deliver($event->platform, $this->config->release ?? $event->release, $event->correlationId, [$exception], $event->eventId, [], $event->userKeyHash);
    }

    /**
     * @param list<array<string, mixed>> $exceptions
     * @param array<string, mixed> $extraFields
     */
    private function deliver(string $platform, ?string $release, ?string $correlationId, array $exceptions, ?string $eventId = null, array $extraFields = [], ?string $userKeyHash = null): CaptureResult
    {
        if (! $this->tryAcquire()) {
            return new CaptureResult(CaptureOutcome::Limited);
        }
        try {
            $id = $eventId ?? bin2hex(random_bytes(16));
            $event = [
                'event_id' => $id,
                'timestamp' => gmdate('Y-m-d\TH:i:s\Z'),
                'platform' => $platform,
                'level' => $extraFields['level'] ?? 'error',
                'environment' => $this->config->environment,
                'sdk' => ['name' => 'custd.php', 'version' => CustdClient::VERSION],
                'exception' => ['values' => $exceptions],
            ];
            foreach (['message', 'contexts', 'breadcrumbs', 'extra'] as $field) {
                if (isset($extraFields[$field])) {
                    $event[$field] = $extraFields[$field];
                }
            }
            if ($release !== null) {
                $event['release'] = $release;
            }
            if ($userKeyHash !== null) {
                $event['user'] = ['id' => $userKeyHash];
            }
            $tags = isset($extraFields['tags']) && is_array($extraFields['tags']) ? $extraFields['tags'] : [];
            if ($correlationId !== null && preg_match('/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/D', $correlationId) === 1) {
                $tags['correlation_id'] = $correlationId;
            }
            if ($tags !== []) {
                $event['tags'] = $tags;
            }
            $body = json_encode(['event_id' => $id, 'dsn' => $this->config->dsn], JSON_THROW_ON_ERROR)
                ."\n{\"type\":\"event\"}\n".json_encode($event, JSON_THROW_ON_ERROR);
            if (strlen($body) > 16_384) {
                return new CaptureResult(CaptureOutcome::Limited);
            }
            $delivery = new DeliveryRequest($this->config->origin.'/api/v1/errors/api/1/envelope/', $body);
            $status = $this->transport !== null ? ($this->transport)($delivery) : self::send($delivery);

            return new CaptureResult($status >= 200 && $status < 300 ? CaptureOutcome::Accepted : CaptureOutcome::Rejected, $status);
        } catch (\Throwable) {
            return new CaptureResult(CaptureOutcome::Unavailable);
        } finally {
            $this->concurrent--;
        }
    }

    private static function validOptionalUserKeyHash(?string $userKeyHash): bool
    {
        return $userKeyHash === null || preg_match('/^[a-f0-9]{64}$/D', $userKeyHash) === 1;
    }

    private static function scrubErrorMessage(string $raw): string
    {
        if ($raw === '') {
            return '';
        }
        $scrubbed = substr($raw, 0, 4096);
        $scrubbed = preg_replace('/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/', '[email]', $scrubbed) ?? $scrubbed;
        $scrubbed = preg_replace('/\b(bearer)\s+[A-Za-z0-9._~+\/=-]+/i', '$1 [redacted]', $scrubbed) ?? $scrubbed;
        $scrubbed = preg_replace('/\b(?:site_pk_|sk_live_|sk_test_|pk_live_|pk_test_|custd_|gh[pousr]_|AKIA)[A-Za-z0-9_-]{8,}/', '[redacted]', $scrubbed) ?? $scrubbed;
        $scrubbed = preg_replace('/\b(password|passwd|pwd|secret|token|api[_-]?key|apikey|access[_-]?token|refresh[_-]?token|authorization|cookie|set-cookie|client[_-]?secret|private[_-]?key|dsn|credential)\s*([=:])\s*(?:"[^"]*"|\'[^\']*\'|[^\s,;&)]+)/i', '$1$2[redacted]', $scrubbed) ?? $scrubbed;
        $scrubbed = preg_replace('/\d{8,}/', '[number]', $scrubbed) ?? $scrubbed;

        return substr(trim($scrubbed), 0, 1024);
    }

    /** @return list<array{type:string,value?:string,mechanism:array{handled:bool},stacktrace:array{frames:list<array{filename:string,lineno:int,function?:string}>}}> */
    private static function exceptions(CaptureRequest $request, ?string $repoRoot, bool $includeErrorMessage = false): array
    {
        $normalizedRoot = $repoRoot !== null ? rtrim(str_replace('\\', '/', trim($repoRoot)), '/') : '';
        $exceptions = [];
        for ($error = $request->error; $error !== null && count($exceptions) < 4; $error = $error->getPrevious()) {
            $type = get_class($error);
            $type = preg_match('/^[A-Za-z_\\\\][A-Za-z0-9_\\\\]{0,255}$/D', $type) === 1 ? $type : 'Error';
            $frames = [];
            $locations = [['file' => $error->getFile(), 'line' => $error->getLine(), 'function' => null], ...array_slice($error->getTrace(), 0, 23)];
            foreach ($locations as $location) {
                $cleanPath = str_replace('\\', '/', preg_replace('/[?#].*$/', '', $location['file'] ?? '') ?? '');
                $filename = rawurldecode(basename($cleanPath));
                if ($normalizedRoot !== '' && str_starts_with($cleanPath, $normalizedRoot.'/')) {
                    $filename = rawurldecode(substr($cleanPath, strlen($normalizedRoot) + 1));
                }
                if (
                    strlen($filename) <= 256
                    && ! str_starts_with($filename, '/')
                    && ! str_contains($filename, '..')
                    && preg_match('/^(?:[A-Za-z0-9_.+\[\]-]+\/)*[A-Za-z0-9_.+\[\]-]{1,128}\.php$/D', $filename) === 1
                ) {
                    $frame = ['filename' => $filename, 'lineno' => max(0, min((int) ($location['line'] ?? 0), 1_000_000))];
                    $fn = $normalizedRoot !== '' && isset($location['function']) ? ($location['class'] ?? '').($location['type'] ?? '').$location['function'] : null;
                    if (is_string($fn) && preg_match('/^[A-Za-z0-9_\\\\:>-]{1,200}$/D', $fn) === 1) {
                        $frame['function'] = $fn;
                    }
                    $frames[] = $frame;
                }
            }
            $entry = ['type' => $type, 'mechanism' => ['handled' => $request->mode === CaptureMode::Handled], 'stacktrace' => ['frames' => array_reverse($frames)]];
            if ($includeErrorMessage) {
                $scrubbed = self::scrubErrorMessage($error->getMessage());
                if ($scrubbed !== '') {
                    $entry['value'] = $scrubbed;
                }
            }
            $exceptions[] = $entry;
        }

        return array_reverse($exceptions);
    }

    private static function send(DeliveryRequest $request): int
    {
        $handle = curl_init($request->url);
        if ($handle === false) {
            throw new \RuntimeException('custd: error capture transport unavailable');
        }
        try {
            $received = 0;
            curl_setopt_array($handle, [
                CURLOPT_CUSTOMREQUEST => $request->method,
                CURLOPT_POSTFIELDS => $request->body,
                CURLOPT_HTTPHEADER => ['Content-Type: text/plain'],
                CURLOPT_CONNECTTIMEOUT_MS => 500,
                CURLOPT_TIMEOUT_MS => 2000,
                CURLOPT_FOLLOWLOCATION => false,
                CURLOPT_PROTOCOLS => CURLPROTO_HTTPS | CURLPROTO_HTTP,
                CURLOPT_WRITEFUNCTION => static function ($handle, string $chunk) use (&$received): int {
                    $received += strlen($chunk);

                    return $received <= 4096 ? strlen($chunk) : 0;
                },
            ]);
            if (curl_exec($handle) === false) {
                throw new \RuntimeException('custd: error capture transport unavailable');
            }

            return (int) curl_getinfo($handle, CURLINFO_RESPONSE_CODE);
        } finally {
            curl_close($handle);
        }
    }
}
