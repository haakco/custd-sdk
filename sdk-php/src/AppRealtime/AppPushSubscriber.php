<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppRealtime;

use HaakCo\Custd\Admin\App\AppRealtimeGrant;

/**
 * Pure-PHP RFC 6455 WebSocket subscriber matching sdk-js/src/app-push.ts and realtime-api's app wire protocol.
 */
final class AppPushSubscriber
{
    public const PATH = '/api/v1/realtime';

    public const CLOSE_NORMAL = 1000;
    public const CLOSE_REFUSED = 1008;
    public const CLOSE_TOO_LARGE = 1009;
    public const CLOSE_SERVER_ERROR = 1011;
    public const CLOSE_TRY_AGAIN_LATER = 1013;
    public const CLOSE_EXPIRED = 4001;
    public const CLOSE_TOO_SLOW = 4008;

    private readonly AppRealtimeOptions $options;

    /** @var array<string, AppChannelEntry> */
    private array $entries = [];
    private ?WebSocketConnection $connection = null;
    private ?AppChannelEntry $helloEntry = null;
    private bool $ready = false;
    private bool $refused = false;
    private int $refusedRetries = 0;
    private bool $forceFreshHello = false;
    private ?string $lastSeedName = null;
    private int $retries = 0;
    private ?float $retryAt = null;
    private ?float $stableAt = null;
    private ?float $readyDeadline = null;
    private float $heartbeatSeconds = 0.0;
    private ?float $idlePingAt = null;
    private ?float $pongDeadline = null;
    private ?int $maxSubscriptions = null;
    private int $nextName = 0;
    private bool $stopRequested = false;

    /** @var list<\Closure(AppRealtimeChannelEvent): void> */
    private array $changedListeners = [];
    /** @var list<\Closure(string, bool): void> */
    private array $pushedListeners = [];
    /** @var list<\Closure(AppRealtimeError): void> */
    private array $errorListeners = [];
    /** @var list<\Closure(float, ?int): void> */
    private array $readyListeners = [];
    /** @var list<\Closure(int, string): void> */
    private array $closeListeners = [];

    public function __construct(
        private readonly string $url,
        ?AppRealtimeOptions $options = null,
    ) {
        $this->options = $options ?? new AppRealtimeOptions();
    }

    public static function realtimeUrl(string $apiBaseUrl): string
    {
        $trimmed = rtrim($apiBaseUrl, '/') . self::PATH;
        $parsed = parse_url($trimmed);
        if (!is_array($parsed) || !isset($parsed['scheme'], $parsed['host'])) {
            throw new AppRealtimeException("Invalid API base URL: {$apiBaseUrl}");
        }

        $scheme = strtolower($parsed['scheme']);
        $wsScheme = match ($scheme) {
            'http', 'ws' => 'ws',
            'https', 'wss' => 'wss',
            default => throw new AppRealtimeException("Unsupported URL scheme: {$scheme}"),
        };

        $host = $parsed['host'];
        $port = isset($parsed['port']) ? ":{$parsed['port']}" : '';
        $path = $parsed['path'] ?? self::PATH;
        $query = isset($parsed['query']) && $parsed['query'] !== '' ? "?{$parsed['query']}" : '';

        return "{$wsScheme}://{$host}{$port}{$path}{$query}";
    }

    /**
     * @param callable(AppRealtimeChannelEvent): void $listener
     */
    public function onChanged(callable $listener): self
    {
        $this->changedListeners[] = \Closure::fromCallable($listener);

        return $this;
    }

    /**
     * @param callable(string, bool): void $listener
     */
    public function onPushed(callable $listener): self
    {
        $this->pushedListeners[] = \Closure::fromCallable($listener);

        return $this;
    }

    /**
     * @param callable(AppRealtimeError): void $listener
     */
    public function onError(callable $listener): self
    {
        $this->errorListeners[] = \Closure::fromCallable($listener);

        return $this;
    }

    /**
     * @param callable(float, ?int): void $listener
     */
    public function onReady(callable $listener): self
    {
        $this->readyListeners[] = \Closure::fromCallable($listener);

        return $this;
    }

    /**
     * @param callable(int, string): void $listener
     */
    public function onClose(callable $listener): self
    {
        $this->closeListeners[] = \Closure::fromCallable($listener);

        return $this;
    }

    public function watchChannel(AppRealtimeChannelTarget $target): string
    {
        $this->nextName += 1;
        $entry = new AppChannelEntry("c{$this->nextName}", $target);

        if ($this->limitedForSeconds() > 0.0) {
            $this->retryAt = null;
        }
        $this->entries[$entry->name] = $entry;

        if ($this->refused) {
            $this->refused = false;
            $this->refusedRetries = 0;
            $this->retries = 0;
        }
        if ($this->refusedRetries > $this->options->maxRefusedRetries) {
            $this->refusedRetries = $this->options->maxRefusedRetries;
            $this->retryAt = null;
        }

        if ($this->ready) {
            $this->fillPlaces();
        } else {
            $this->connect();
        }

        return $entry->name;
    }

    public function unwatchChannel(string $subscriptionName): void
    {
        $entry = $this->entries[$subscriptionName] ?? null;
        if ($entry === null) {
            return;
        }

        unset($this->entries[$subscriptionName]);
        $entry->active = false;
        $entry->clearTimers();

        if ($this->ready) {
            $this->sendFrame([
                'type' => 'unsubscribe',
                'subscription' => $entry->name,
            ]);
        }

        if ($this->entries === []) {
            $this->disconnect('no watched channels');
        } elseif ($this->ready) {
            $this->fillPlaces();
        }
    }

    public function tick(float $timeoutSeconds = 0.05): void
    {
        $now = $this->now();

        if ($this->connection === null && $this->retryAt !== null && $now >= $this->retryAt) {
            $this->retryAt = null;
            $this->connect();
        }

        if ($this->connection !== null && !$this->connection->isClosed()) {
            $wait = $this->computePollTimeout($now, $timeoutSeconds);
            $frames = $this->connection->poll($wait);
            foreach ($frames as $frame) {
                $this->handleTransportFrame($frame);
                if ($this->connection === null) {
                    break;
                }
            }
        } elseif ($timeoutSeconds > 0.0) {
            $wait = $this->computePollTimeout($now, $timeoutSeconds);
            if ($wait > 0.0) {
                usleep((int) floor($wait * 1_000_000));
            }
        }

        $this->processTimers($this->now());
    }

    /**
     * Runs the subscriber loop until stop() is called, $shouldStop returns true, or $maxSeconds elapses.
     *
     * @param (callable(): bool)|null $shouldStop
     */
    public function run(?float $maxSeconds = null, ?callable $shouldStop = null, float $tickSeconds = 0.05): void
    {
        $this->stopRequested = false;
        $deadline = $maxSeconds !== null ? $this->now() + $maxSeconds : null;

        while (!$this->stopRequested) {
            if ($shouldStop !== null && $shouldStop()) {
                break;
            }
            if ($deadline !== null) {
                $remaining = $deadline - $this->now();
                if ($remaining <= 0.0) {
                    break;
                }
                $this->tick(min($tickSeconds, $remaining));
            } else {
                $this->tick($tickSeconds);
            }
        }
    }

    public function stop(): void
    {
        $this->stopRequested = true;
    }

    public function close(string $reason = 'closed'): void
    {
        $this->stopRequested = true;
        foreach ($this->entries as $entry) {
            $entry->clearTimers();
            $this->emitPushed($entry->target->channel, false);
        }
        $this->disconnect($reason);
    }

    public function isConnected(): bool
    {
        return $this->connection !== null && !$this->connection->isClosed();
    }

    public function isReady(): bool
    {
        return $this->ready;
    }

    public function heartbeatSeconds(): float
    {
        return $this->heartbeatSeconds;
    }

    public function maxSubscriptions(): ?int
    {
        return $this->maxSubscriptions;
    }

    public function watchedCount(): int
    {
        return count($this->entries);
    }

    public function reconnectAttempts(): int
    {
        return $this->retries;
    }

    private function connect(): void
    {
        if ($this->connection !== null || $this->retryAt !== null || $this->refused || $this->entries === []) {
            return;
        }

        $picked = $this->acquireHelloGrant();
        if ($picked === null) {
            foreach ($this->entries as $entry) {
                $this->emitPushed($entry->target->channel, false);
            }
            $this->scheduleReconnect();

            return;
        }

        $this->helloEntry = $picked['entry'];
        $this->openConnection([
            'type' => 'hello',
            'mode' => 'app',
            'grant' => $picked['grant']->token,
        ]);
    }

    /**
     * @return array{entry: AppChannelEntry, grant: AppRealtimeGrant}|null
     */
    private function acquireHelloGrant(): ?array
    {
        $forceFresh = $this->forceFreshHello;
        $tried = [];
        foreach ($this->orderedEntries() as $candidate) {
            if (!$candidate->active || isset($tried[$candidate->name])) {
                continue;
            }
            $tried[$candidate->name] = true;
            $this->lastSeedName = $candidate->name;
            $grant = $this->ensureGrant($candidate, $forceFresh);
            if ($grant !== null) {
                return ['entry' => $candidate, 'grant' => $grant];
            }
        }

        return null;
    }

    /**
     * @param array<string, mixed> $helloFrame
     */
    private function openConnection(array $helloFrame): void
    {
        try {
            $connection = WebSocketConnection::connect(
                $this->url,
                $this->options->connectTimeoutSeconds,
                $this->options->maxFrameBytes,
                $this->options->verifyTls,
                $this->options->origin,
            );
        } catch (AppRealtimeException $e) {
            $this->emitError(new AppRealtimeError('connect_failed', $e->getMessage()));
            foreach ($this->entries as $entry) {
                $this->emitPushed($entry->target->channel, false);
            }
            $this->scheduleReconnect();

            return;
        }

        $this->connection = $connection;
        $this->readyDeadline = $this->now() + $this->options->answerTimeoutSeconds;
        $this->sendFrame($helloFrame);
    }

    private function disconnect(string $reason): void
    {
        $this->retryAt = null;
        $this->stableAt = null;
        $this->readyDeadline = null;
        $this->clearHeartbeatTimers();
        $this->heartbeatSeconds = 0.0;
        $this->ready = false;
        $this->refused = false;
        $this->refusedRetries = 0;
        $this->forceFreshHello = false;
        $this->retries = 0;
        $this->helloEntry = null;

        $connection = $this->connection;
        $this->connection = null;
        if ($connection !== null) {
            $connection->close(self::CLOSE_NORMAL, $reason);
            $this->emitClose(self::CLOSE_NORMAL, $reason);
        }
    }

    private function handleTransportFrame(WebSocketFrame $frame): void
    {
        if ($frame->opcode === WebSocketFrame::OPCODE_CLOSE) {
            $this->handleClosed($frame->closeCode(), $frame->closeReason(), false);

            return;
        }

        if ($this->ready && $this->heartbeatSeconds > 0.0) {
            $this->armIdlePing();
        }

        if ($frame->opcode === WebSocketFrame::OPCODE_TEXT) {
            $this->receiveJsonFrame($frame->payload);
        }
    }

    private function receiveJsonFrame(string $payload): void
    {
        $decoded = json_decode($payload, true);
        if (!is_array($decoded)) {
            return;
        }

        $type = $decoded['type'] ?? null;
        if (!is_string($type)) {
            return;
        }

        if ($type === 'pong') {
            return;
        }

        if ($type === 'ready') {
            $this->handleReadyFrame($decoded);

            return;
        }

        if ($type === 'error') {
            $code = is_string($decoded['code'] ?? null) ? $decoded['code'] : 'error';
            $message = is_string($decoded['message'] ?? null) ? $decoded['message'] : null;
            $subscription = is_string($decoded['subscription'] ?? null) ? $decoded['subscription'] : null;
            $channel = is_string($decoded['channel'] ?? null)
                ? $decoded['channel']
                : ($subscription !== null && isset($this->entries[$subscription]) ? $this->entries[$subscription]->target->channel : null);
            $this->emitError(new AppRealtimeError($code, $message, $channel, $subscription));

            return;
        }

        $subscription = is_string($decoded['subscription'] ?? null) ? $decoded['subscription'] : null;
        if ($subscription === null) {
            if ($type === 'refused') {
                $code = is_string($decoded['code'] ?? null) ? $decoded['code'] : 'refused';
                $message = is_string($decoded['message'] ?? null) ? $decoded['message'] : null;
                $this->emitError(new AppRealtimeError($code, $message));
            }

            return;
        }

        $entry = $this->entries[$subscription] ?? null;
        if ($entry === null) {
            return;
        }

        $this->receiveChannelFrame($entry, $type, $decoded);
    }

    /**
     * @param array<array-key, mixed> $frame
     */
    private function handleReadyFrame(array $frame): void
    {
        $this->ready = true;
        $this->forceFreshHello = false;
        $this->readyDeadline = null;

        $heartbeat = $frame['heartbeatSeconds'] ?? null;
        $this->heartbeatSeconds = (is_int($heartbeat) || is_float($heartbeat)) && $heartbeat > 0
            ? (float) $heartbeat
            : 0.0;
        if ($this->heartbeatSeconds > 0.0) {
            $this->armIdlePing();
        }

        $maxSubs = $frame['maxSubscriptions'] ?? null;
        $this->maxSubscriptions = (is_int($maxSubs) || is_float($maxSubs)) && $maxSubs > 0
            ? (int) $maxSubs
            : null;

        foreach ($this->entries as $entry) {
            $entry->hasPlace = false;
        }

        $this->emitReady($this->heartbeatSeconds, $this->maxSubscriptions);
        $this->fillPlaces();
    }

    /**
     * @param array<array-key, mixed> $frame
     */
    private function receiveChannelFrame(AppChannelEntry $entry, string $type, array $frame): void
    {
        $revision = is_int($frame['revision'] ?? null) ? $frame['revision'] : null;

        if ($type === 'subscribed') {
            $this->startStableTimer();
            if ($entry->grant !== null && $this->grantRemainingSeconds($entry->grant) > 0.0) {
                $entry->grantRetries = 0;
            }
            $this->emitPushed($entry->target->channel, true);
            $this->emitChanged(new AppRealtimeChannelEvent(
                $entry->target->channel,
                AppRealtimeChannelEvent::REASON_SUBSCRIBED,
                $revision,
            ));
            $this->scheduleRenew($entry);

            return;
        }

        if ($type === 'channel.changed') {
            $this->emitChanged(new AppRealtimeChannelEvent(
                $entry->target->channel,
                AppRealtimeChannelEvent::REASON_PUSHED,
                $revision,
            ));

            return;
        }

        if ($type === 'refused') {
            $code = is_string($frame['code'] ?? null) ? $frame['code'] : 'refused';
            $message = is_string($frame['message'] ?? null) ? $frame['message'] : null;
            $this->emitError(new AppRealtimeError($code, $message, $entry->target->channel, $entry->name));
            $this->handleRefusedChannel($entry, $code);
        }
    }

    private function handleRefusedChannel(AppChannelEntry $entry, string $code): void
    {
        if ($code === 'duplicate_subscription') {
            $this->emitPushed($entry->target->channel, true);
            $this->scheduleRenew($entry);

            return;
        }

        if ($code === 'subscription_limit') {
            $entry->renewAt = null;
            $entry->hasPlace = false;
            $entry->limitedUntil = $this->now() + $this->slowRetryDelay();
            $this->emitPushed($entry->target->channel, false);
            $this->schedulePlaceRetry($entry, max(0.0, $entry->limitedUntil - $this->now()));

            return;
        }

        $entry->renewAt = null;
        $entry->grant = null;
        $this->emitPushed($entry->target->channel, false);

        if ($code === 'grant_expired') {
            $this->scheduleExpiredGrantRetry($entry);

            return;
        }

        $this->scheduleGrantRetry($entry);
    }

    private function fillPlaces(): void
    {
        $used = 0;
        foreach ($this->entries as $entry) {
            if ($entry->hasPlace) {
                $used += 1;
            }
        }

        $now = $this->now();
        foreach ($this->entries as $entry) {
            if ($entry->hasPlace || $entry->grantRetryAt !== null) {
                continue;
            }
            if ($entry->limitedUntil > $now) {
                $this->emitPushed($entry->target->channel, false);
                $this->schedulePlaceRetry($entry, $entry->limitedUntil - $now);
            } elseif ($this->maxSubscriptions === null || $used < $this->maxSubscriptions) {
                $used += 1;
                $entry->hasPlace = true;
                $this->subscribeChannel($entry);
            } else {
                $this->emitPushed($entry->target->channel, false);
            }
        }
    }

    private function subscribeChannel(AppChannelEntry $entry, bool $forceFresh = false): void
    {
        $entry->grantRetryAt = null;
        $entry->grantRetryForceFresh = false;
        $entry->grantRetryIsPlace = false;

        $grant = $this->ensureGrant($entry, $forceFresh);
        if (!$entry->active || !$this->ready || $this->connection === null) {
            return;
        }
        if ($grant === null) {
            $this->emitPushed($entry->target->channel, false);
            $this->scheduleGrantRetry($entry);

            return;
        }

        $this->sendFrame([
            'type' => 'subscribe',
            'subscription' => $entry->name,
            'channel' => $entry->target->channel,
            'grant' => $grant->token,
        ]);
    }

    private function renewChannel(AppChannelEntry $entry): void
    {
        if (!$entry->active || !$this->ready || $this->connection === null) {
            return;
        }

        $grant = $this->ensureGrant($entry, true);
        if ($grant === null) {
            if ($entry->grant === null || $this->grantRemainingSeconds($entry->grant) <= 0.0) {
                $this->emitPushed($entry->target->channel, false);
            }
            $this->scheduleRenewRetry($entry);

            return;
        }

        if ($this->grantRemainingSeconds($grant) > 0.0) {
            $entry->grantRetries = 0;
        }

        $this->sendFrame([
            'type' => 'renew',
            'grant' => $grant->token,
        ]);
        $this->scheduleRenew($entry);
    }

    private function ensureGrant(AppChannelEntry $entry, bool $forceFresh): ?AppRealtimeGrant
    {
        if (!$forceFresh && $entry->grant !== null && $this->grantRemainingSeconds($entry->grant) > $this->options->grantReuseMarginSeconds) {
            return $entry->grant;
        }

        try {
            $grant = ($entry->target->getGrant)();
        } catch (\Throwable $e) {
            $this->emitError(new AppRealtimeError('grant_failed', $e->getMessage(), $entry->target->channel, $entry->name));

            return null;
        }

        if ($entry->active) {
            $entry->grant = $grant;
        }

        return $grant;
    }

    private function scheduleRenew(AppChannelEntry $entry): void
    {
        $entry->renewAt = null;
        if (!$entry->active || $entry->grant === null) {
            return;
        }

        $remaining = $this->grantRemainingSeconds($entry->grant);
        if ($remaining <= 0.0) {
            $delay = $this->boundedBackoffDelay($entry->grantRetries);
            $entry->grantRetries += 1;
        } else {
            $delay = $remaining * $this->options->grantRenewFraction;
        }

        $entry->renewAt = $this->now() + $delay;
    }

    private function scheduleExpiredGrantRetry(AppChannelEntry $entry): void
    {
        if (!$entry->active || !$this->ready) {
            return;
        }

        $delay = $this->boundedBackoffDelay($entry->grantRetries);
        $entry->grantRetries += 1;
        $entry->grantRetryAt = $this->now() + $delay;
        $entry->grantRetryForceFresh = true;
        $entry->grantRetryIsPlace = false;
    }

    private function scheduleRenewRetry(AppChannelEntry $entry): void
    {
        if (!$entry->active || !$this->ready) {
            return;
        }

        $delay = $this->jitteredDelay($entry->grantRetries);
        $entry->grantRetries += 1;
        $entry->renewAt = $this->now() + $delay;
    }

    private function scheduleGrantRetry(AppChannelEntry $entry): void
    {
        if (!$entry->active || !$this->ready) {
            return;
        }

        $entry->grant = null;
        $entry->hasPlace = false;
        $delay = $this->jitteredDelay($entry->grantRetries);
        $entry->grantRetries += 1;
        $this->schedulePlaceRetry($entry, $delay);
        $this->fillPlaces();
    }

    private function schedulePlaceRetry(AppChannelEntry $entry, float $delay): void
    {
        $entry->grantRetryAt = $this->now() + $delay;
        $entry->grantRetryForceFresh = false;
        $entry->grantRetryIsPlace = true;
    }

    private function handleClosed(int $code, string $reason, bool $sendCloseFrame = true): void
    {
        $connection = $this->connection;
        if ($connection === null) {
            return;
        }

        $helloEntry = $this->helloEntry;
        $this->connection = null;
        $this->helloEntry = null;
        $this->ready = false;
        $this->stableAt = null;
        $this->readyDeadline = null;
        $this->clearHeartbeatTimers();
        $this->heartbeatSeconds = 0.0;

        $connection->close($code, $reason, $sendCloseFrame);

        foreach ($this->entries as $entry) {
            $entry->clearTimers();
            $this->emitPushed($entry->target->channel, false);
        }

        if ($code === self::CLOSE_REFUSED) {
            $this->invalidateAllGrants($helloEntry);
            $this->forceFreshHello = true;
            $this->refusedRetries += 1;
        } elseif ($code === self::CLOSE_EXPIRED) {
            $this->invalidateAllGrants($helloEntry);
            $this->forceFreshHello = true;
        }

        $this->emitClose($code, $reason);
        $this->scheduleReconnect();
    }

    private function processTimers(float $now): void
    {
        if ($this->connection !== null && $this->readyDeadline !== null && $now >= $this->readyDeadline) {
            $this->handleClosed(self::CLOSE_TRY_AGAIN_LATER, 'ready timeout');

            return;
        }

        if ($this->connection !== null && $this->pongDeadline !== null && $now >= $this->pongDeadline) {
            $this->handleClosed(self::CLOSE_TRY_AGAIN_LATER, 'heartbeat timeout', false);

            return;
        }

        if ($this->connection !== null && $this->ready && $this->idlePingAt !== null && $now >= $this->idlePingAt) {
            $this->idlePingAt = null;
            $this->pongDeadline = $now + $this->options->answerTimeoutSeconds;
            $this->sendFrame(['type' => 'ping']);
        }

        if ($this->stableAt !== null && $now >= $this->stableAt) {
            $this->stableAt = null;
            $this->retries = 0;
            $this->refusedRetries = 0;
        }

        foreach (array_values($this->entries) as $entry) {
            if (!$entry->active || !$this->ready) {
                continue;
            }
            if ($entry->grantRetryAt !== null && $now >= $entry->grantRetryAt) {
                $isPlace = $entry->grantRetryIsPlace;
                $forceFresh = $entry->grantRetryForceFresh;
                $entry->grantRetryAt = null;
                $entry->grantRetryIsPlace = false;
                $entry->grantRetryForceFresh = false;
                if ($isPlace) {
                    $this->fillPlaces();
                } else {
                    $this->subscribeChannel($entry, $forceFresh);
                }
            }
            if ($entry->renewAt !== null && $now >= $entry->renewAt) {
                $entry->renewAt = null;
                $this->renewChannel($entry);
            }
        }
    }

    private function computePollTimeout(float $now, float $maxTimeout): float
    {
        $timeout = max(0.0, $maxTimeout);
        $deadlines = [
            $this->retryAt,
            $this->readyDeadline,
            $this->idlePingAt,
            $this->pongDeadline,
            $this->stableAt,
        ];
        foreach ($this->entries as $entry) {
            $deadlines[] = $entry->renewAt;
            $deadlines[] = $entry->grantRetryAt;
        }

        foreach ($deadlines as $deadline) {
            if ($deadline !== null) {
                $timeout = min($timeout, max(0.0, $deadline - $now));
            }
        }

        return $timeout;
    }

    private function scheduleReconnect(): void
    {
        if ($this->entries === [] || $this->retryAt !== null) {
            return;
        }

        $delay = $this->reconnectDelay();
        $this->retries += 1;
        $this->retryAt = $this->now() + $delay;
    }

    private function reconnectDelay(): float
    {
        $delay = $this->refusedRetries <= $this->options->maxRefusedRetries
            ? $this->jitteredDelay($this->retries)
            : $this->slowRetryDelay();

        return max($delay, $this->limitedForSeconds());
    }

    private function slowRetryDelay(): float
    {
        $span = max(0.0, $this->options->maxRefusedRetrySeconds - $this->options->minRefusedRetrySeconds);

        return $this->options->minRefusedRetrySeconds + ($this->randomFloat() * $span);
    }

    private function limitedForSeconds(): float
    {
        if ($this->entries === []) {
            return 0.0;
        }

        $earliest = null;
        foreach ($this->entries as $entry) {
            $earliest = $earliest === null ? $entry->limitedUntil : min($earliest, $entry->limitedUntil);
        }

        return max(0.0, $earliest - $this->now());
    }

    private function startStableTimer(): void
    {
        if ($this->stableAt !== null) {
            return;
        }
        $this->stableAt = $this->now() + $this->options->stableConnectionSeconds;
    }

    private function armIdlePing(): void
    {
        $this->clearHeartbeatTimers();
        if ($this->connection === null || !$this->ready || $this->heartbeatSeconds <= 0.0) {
            return;
        }
        $this->idlePingAt = $this->now() + $this->heartbeatSeconds;
    }

    private function clearHeartbeatTimers(): void
    {
        $this->idlePingAt = null;
        $this->pongDeadline = null;
    }

    private function boundedBackoffDelay(int $attempt): float
    {
        $exponent = min(max(0, $attempt), 30);

        return min($this->options->minRetrySeconds * (2 ** $exponent), $this->options->maxRetrySeconds);
    }

    private function jitteredDelay(int $attempt): float
    {
        return $this->randomFloat() * $this->boundedBackoffDelay($attempt);
    }

    private function invalidateAllGrants(?AppChannelEntry $helloEntry): void
    {
        if ($helloEntry !== null) {
            $helloEntry->grant = null;
        }
        foreach ($this->entries as $entry) {
            $entry->grant = null;
        }
    }

    /**
     * @return list<AppChannelEntry>
     */
    private function orderedEntries(): array
    {
        $list = array_values($this->entries);
        if (count($list) <= 1 || $this->lastSeedName === null) {
            return $list;
        }

        $foundIndex = null;
        foreach ($list as $index => $entry) {
            if ($entry->name === $this->lastSeedName) {
                $foundIndex = $index;
                break;
            }
        }
        if ($foundIndex === null) {
            return $list;
        }

        $start = ($foundIndex + 1) % count($list);

        return [...array_slice($list, $start), ...array_slice($list, 0, $start)];
    }

    /**
     * @param array<string, mixed> $frame
     */
    private function sendFrame(array $frame): void
    {
        if ($this->connection === null || $this->connection->isClosed()) {
            return;
        }

        $encoded = json_encode($frame, JSON_THROW_ON_ERROR);
        $this->connection->sendText($encoded);
    }

    private function grantRemainingSeconds(AppRealtimeGrant $grant): float
    {
        try {
            $expiresAt = new \DateTimeImmutable($grant->expiresAt);
        } catch (\Exception) {
            return 0.0;
        }

        return (float) $expiresAt->format('U.u') - $this->now();
    }

    private function randomFloat(): float
    {
        if ($this->options->random !== null) {
            $value = ($this->options->random)();

            return max(0.0, min(0.999999999, $value));
        }

        return random_int(0, 999_999) / 1_000_000;
    }

    private function now(): float
    {
        if ($this->options->clock !== null) {
            return ($this->options->clock)();
        }

        return microtime(true);
    }

    private function emitChanged(AppRealtimeChannelEvent $event): void
    {
        foreach ($this->changedListeners as $listener) {
            $listener($event);
        }
    }

    private function emitPushed(string $channel, bool $on): void
    {
        foreach ($this->pushedListeners as $listener) {
            $listener($channel, $on);
        }
    }

    private function emitError(AppRealtimeError $error): void
    {
        foreach ($this->errorListeners as $listener) {
            $listener($error);
        }
    }

    private function emitReady(float $heartbeatSeconds, ?int $maxSubscriptions): void
    {
        foreach ($this->readyListeners as $listener) {
            $listener($heartbeatSeconds, $maxSubscriptions);
        }
    }

    private function emitClose(int $code, string $reason): void
    {
        foreach ($this->closeListeners as $listener) {
            $listener($code, $reason);
        }
    }
}
