<?php

declare(strict_types=1);

namespace HaakCo\Custd\ErrorTracking;

use HaakCo\Custd\CustdClient;
use HaakCo\Custd\DeliveryAnswer;
use HaakCo\Custd\SingleAttemptPost;

/** Native bounded error capture with a refilling 20-event burst bucket. No global scope or retry queue: see Resend. */
final class Client
{
    private const MAX_CAPTURES = 20.0;

    private const MAX_CONCURRENT = 4;

    private const MAX_ENVELOPE_BYTES = 16_384;

    /** The frames each exception keeps when a report is too large, tried in this order. */
    private const FRAMES_WHEN_LARGE = [8, 3];

    /** Applied in order. The query, location and phone patterns are the same in every SDK. */
    private const SCRUB_PATTERNS = [
        '/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/' => '[email]',
        '/\b((?:proxy-)?authorization\\\\?["\']?\s*[:=]>?\s*)(?:"[^"]*"|\'[^\']*\'|\\\\?["\']?(?:(?:bearer|basic|digest|negotiate|token|apikey)\s+)?[^\s"\',;&)\\\\]+)/i' => '$1[redacted]',
        '/\b(bearer)\s+[^\s"\',;]+/i' => '$1 [redacted]',
        '/\b(?:site_pk_|sk_live_|sk_test_|pk_live_|pk_test_|custd_|gh[pousr]_|AKIA)[A-Za-z0-9_-]{8,}/' => '[redacted]',
        '/\b(password|passwd|pwd|secret|token|api[_-]?key|apikey|access[_-]?token|refresh[_-]?token|cookie|set-cookie|client[_-]?secret|private[_-]?key|dsn|credential)\s*([=:])\s*(?:"[^"]*"|\'[^\']*\'|[^\s,;&)]+)/i' => '$1$2[redacted]',
        '/([A-Za-z][A-Za-z0-9+.-]{1,30}:\/\/[^\s?"\'<>`]*)\?[^\s"\'<>`]+/' => '$1?[query]',
        '/([A-Za-z0-9_\/.~%-])\?[A-Za-z0-9_.%~\[\]-]+=[^\s"\'<>`]*/' => '$1?[query]',
        '/(^|[^A-Za-z0-9_.])(?:[-+]?[0-9]{1,3}\.[0-9]{4,}(?:\s{0,3},\s{0,3}|\s{1,3})[-+]?[0-9]{1,3}\.[0-9]{2,}|[-+]?[0-9]{1,3}\.[0-9]{2,}(?:\s{0,3},\s{0,3}|\s{1,3})[-+]?[0-9]{1,3}\.[0-9]{4,})\b/' => '$1[location]',
        '/(^|[^A-Za-z0-9_.+-])(?:\+[1-9][0-9]{0,2}[ -]?\([0-9]{1,4}\)[ -]?[0-9]{2,4}(?:[ -][0-9]{2,7}){1,4}|\+[1-9][0-9]{0,2}\)?[ -](?:[0-9]{1,4}(?:[ -][0-9]{2,4}){2,4}|[0-9]{2,4}[ -][0-9]{4,9}|[0-9]{7,12})|\+[2-9][0-9]{3,6}(?:(?:[ -][0-9]{3,4}){2}|[ -][0-9]{5,9})|\+1[2-9][0-9]{2}[ -][0-9]{3}[ -][0-9]{4})\b/' => '$1[phone]',
        '/(^|[^A-Za-z0-9_.+-])(?:\(?0[0-9]{1,4}\)?[ -][0-9]{3,4}[ -][0-9]{3,4}|\(?0[0-9]{2,4}\)?[ -][0-9]{6,9}|0[1-9](?:[ -][0-9]{2}){4}|(?:\([0-9]{3}\) ?|[0-9]{3}[ -])[0-9]{3}[ -][0-9]{4})\b/' => '$1[phone]',
        '/\d{8,}/' => '[number]',
    ];

    private float $tokens = self::MAX_CAPTURES;

    private int $concurrent = 0;

    private float $lastRefill;

    /** @param null|callable(DeliveryRequest):(int|DeliveryAnswer) $transport Returns an HTTP status or an answer; throws on transport failure. */
    public function __construct(private readonly Config $config, private readonly mixed $transport = null)
    {
        $this->lastRefill = $this->now();
    }

    /**
     * Build a client using CUSTD_ERROR_WRITE_KEY and CUSTD_API_URL defaults.
     *
     * @param null|callable(DeliveryRequest):(int|DeliveryAnswer) $transport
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
        ?string $commit = null,
        ?string $repoPath = null,
    ): self {
        return new self(
            Config::fromEnv($baseUrl, $writeKey, $environment, $release, $repoRoot, $refillPerMinute, $clock, $includeErrorMessage, $env, $commit, $repoPath),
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
        $extraFields = $this->config->commit !== null ? ['tags' => ['commit' => $this->config->commit]] : [];
        if ($this->config->includeErrorMessage) {
            $scrubbed = self::scrubErrorMessage($request->error->getMessage());
            if ($scrubbed !== '') {
                $extraFields['message'] = $scrubbed;
            }
        }

        $trace = self::trace($request->traceId, $request->spanId);
        if ($trace !== []) {
            $extraFields['contexts'] = ['trace' => $trace];
        }

        return $this->deliver(
            'php',
            $this->config->release,
            $request->correlationId,
            $this->exceptions($request),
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
        $trace = self::trace($traceId, $spanId);
        if ($trace !== []) {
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
     * Its message is scrubbed again, and dropped unless Config::includeErrorMessage is on.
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
                if ($frame->inApp !== null) {
                    $out['in_app'] = $frame->inApp;
                }

                return $out;
            },
            $event->frames,
        );
        $exception = ['type' => $event->exceptionType, 'mechanism' => ['handled' => $event->mode === CaptureMode::Handled], 'stacktrace' => ['frames' => $frames]];
        $extraFields = [];
        $scrubbed = $this->config->includeErrorMessage ? self::scrubErrorMessage($event->message ?? '') : '';
        if ($scrubbed !== '') {
            $exception['value'] = $scrubbed;
            $extraFields['message'] = $scrubbed;
        }

        $trace = self::trace($event->traceId, $event->spanId);
        if ($trace !== []) {
            $extraFields['contexts'] = ['trace' => $trace];
        }

        return $this->deliver($event->platform, $this->config->release ?? $event->release, $event->correlationId, [$exception], $event->eventId, $extraFields, $event->userKeyHash);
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
            $body = $this->envelope($id, $event);
            foreach (self::FRAMES_WHEN_LARGE as $count) {
                if (strlen($body) > self::MAX_ENVELOPE_BYTES) {
                    $event['exception']['values'] = self::newestFrames($exceptions, $count);
                    $body = $this->envelope($id, $event);
                }
            }
            if (strlen($body) > self::MAX_ENVELOPE_BYTES) {
                return new CaptureResult(CaptureOutcome::Limited);
            }

            return $this->post($id, $body, 0);
        } catch (\Throwable) {
            return new CaptureResult(CaptureOutcome::Unavailable);
        } finally {
            $this->concurrent--;
        }
    }

    /** Send a report again. Its result has the next Resend, when there is one. Call this from a queue, never in a request. */
    public function resend(Resend $resend): CaptureResult
    {
        return $this->post($resend->eventId, $this->envelopeHead($resend->eventId).$resend->event, $resend->resends + 1);
    }

    private function post(string $id, string $body, int $resends): CaptureResult
    {
        $delivery = new DeliveryRequest($this->config->origin.'/api/v1/errors/api/1/envelope/', $body);
        try {
            $answer = $this->transport !== null ? ($this->transport)($delivery) : self::send($delivery);
            $answer = $answer instanceof DeliveryAnswer ? $answer : new DeliveryAnswer($answer);
        } catch (\Throwable) {
            $answer = null;
        }
        $wait = Resend::waitSeconds($resends, $answer?->status, $answer?->retryAfter, mt_rand() / mt_getrandmax());
        $resend = $wait !== null ? new Resend($id, substr($body, strlen($this->envelopeHead($id))), $resends, (int) ceil($wait)) : null;
        if ($answer === null) {
            return new CaptureResult(CaptureOutcome::Unavailable, resend: $resend);
        }
        $isAccepted = $answer->status >= 200 && $answer->status < 300;

        return new CaptureResult($isAccepted ? CaptureOutcome::Accepted : CaptureOutcome::Rejected, $answer->status, $resend);
    }

    /** @param array<string, mixed> $event */
    private function envelope(string $id, array $event): string
    {
        return $this->envelopeHead($id).json_encode($event, JSON_THROW_ON_ERROR | JSON_INVALID_UTF8_SUBSTITUTE);
    }

    private function envelopeHead(string $id): string
    {
        return json_encode(['event_id' => $id, 'dsn' => $this->config->dsn], JSON_THROW_ON_ERROR)."\n{\"type\":\"event\"}\n";
    }

    /**
     * Four chained exceptions with long paths can exceed the envelope limit. The newest frames, which are last, identify
     * the error, so the older ones go first.
     *
     * @param list<array<string, mixed>> $exceptions
     * @return list<array<string, mixed>>
     */
    private static function newestFrames(array $exceptions, int $count): array
    {
        foreach ($exceptions as &$exception) {
            $exception['stacktrace']['frames'] = array_slice($exception['stacktrace']['frames'], -$count);
        }

        return $exceptions;
    }

    /** @return array<string, string> the W3C trace an error happened in, or nothing when the ID is malformed */
    private static function trace(?string $traceId, ?string $spanId): array
    {
        if ($traceId === null || preg_match('/^[0-9a-f]{32}$/D', $traceId) !== 1) {
            return [];
        }
        $trace = ['trace_id' => $traceId];
        if ($spanId !== null && preg_match('/^[0-9a-f]{16}$/D', $spanId) === 1) {
            $trace['span_id'] = $spanId;
        }

        return $trace;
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
        // A failed pattern yields no message rather than an unscrubbed one.
        $scrubbed = preg_replace(array_keys(self::SCRUB_PATTERNS), array_values(self::SCRUB_PATTERNS), self::cut($raw, 4096)) ?? '';

        return self::cut(trim($scrubbed), 1024);
    }

    /** Cut to at most $bytes bytes without splitting a multi-byte UTF-8 character. */
    private static function cut(string $text, int $bytes): string
    {
        if (strlen($text) <= $bytes) {
            return $text;
        }
        $end = $bytes;
        while ($end > $bytes - 3 && (ord($text[$end]) & 0xC0) === 0x80) {
            $end--;
        }

        return substr($text, 0, $end);
    }

    /** @return list<array{type:string,value?:string,mechanism:array{handled:bool},stacktrace:array{frames:list<array{filename:string,lineno:int,function?:string,in_app?:bool}>}}> */
    private function exceptions(CaptureRequest $request): array
    {
        $exceptions = [];
        for ($error = $request->error; $error !== null && count($exceptions) < 4; $error = $error->getPrevious()) {
            $type = get_class($error);
            $type = preg_match('/^[A-Za-z_\\\\][A-Za-z0-9_\\\\]{0,255}$/D', $type) === 1 ? $type : 'Error';
            $entry = ['type' => $type, 'mechanism' => ['handled' => $request->mode === CaptureMode::Handled], 'stacktrace' => ['frames' => array_reverse($this->frames($error))]];
            if ($this->config->includeErrorMessage) {
                $scrubbed = self::scrubErrorMessage($error->getMessage());
                if ($scrubbed !== '') {
                    $entry['value'] = $scrubbed;
                }
            }
            $exceptions[] = $entry;
        }

        return array_reverse($exceptions);
    }

    /** @return list<array{filename:string,lineno:int,function?:string,in_app?:bool}> newest first */
    private function frames(\Throwable $error): array
    {
        $frames = [];
        foreach (StackLocation::of($error) as $location) {
            $filename = $this->framePath($location->file);
            if ($filename === null) {
                continue;
            }
            $frame = ['filename' => $filename, 'lineno' => max(0, min($location->line, 1_000_000))];
            if ($location->function !== null) {
                $frame['function'] = $location->function;
            }
            $inApp = $this->inApp($location->file);
            if ($inApp !== null) {
                $frame['in_app'] = $inApp;
            }
            $frames[] = $frame;
        }

        return $frames;
    }

    /** Whether a file is the application's own code; null when no repository root tells. */
    private function inApp(string $file): ?bool
    {
        $path = str_replace('\\', '/', $file);
        $root = $this->repoRoot();
        $isInside = $root !== '' && str_starts_with($path, $root.'/');
        $path = $isInside ? substr($path, strlen($root)) : $path;
        if (str_contains($path, '/vendor/')) {
            return false;
        }

        return $isInside ? true : null;
    }

    private function repoRoot(): string
    {
        return rtrim(str_replace('\\', '/', trim($this->config->repoRoot ?? '')), '/');
    }

    /** The file's path in the repository, else its base name; null when even that is unsafe to send. */
    private function framePath(string $file): ?string
    {
        $path = str_replace('\\', '/', preg_replace('/[?#].*$/', '', $file) ?? '');
        $name = rawurldecode(basename($path));
        if (! self::isSafeFramePath($name)) {
            return null;
        }
        $root = $this->repoRoot();
        if ($root === '' || ! str_starts_with($path, $root.'/')) {
            return $name;
        }
        $prefix = $this->config->repoPath !== null ? $this->config->repoPath.'/' : '';
        $repositoryPath = $prefix.rawurldecode(substr($path, strlen($root) + 1));

        return self::isSafeFramePath($repositoryPath) ? $repositoryPath : $name;
    }

    private static function isSafeFramePath(string $path): bool
    {
        return strlen($path) <= 256
            && ! str_contains($path, '..')
            && preg_match('/^(?:[A-Za-z0-9_.+\[\]-]+\/)*[A-Za-z0-9_.+\[\]-]{1,128}\.php$/D', $path) === 1;
    }

    private static function send(DeliveryRequest $request): DeliveryAnswer
    {
        return SingleAttemptPost::send($request->url, $request->body, ['Content-Type: text/plain'], 500);
    }
}
