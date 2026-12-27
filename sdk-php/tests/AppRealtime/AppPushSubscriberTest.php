<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests\AppRealtime;

use HaakCo\Custd\Admin\App\AppRealtimeGrant;
use HaakCo\Custd\AppRealtime\AppPushSubscriber;
use HaakCo\Custd\AppRealtime\AppRealtimeChannelEvent;
use HaakCo\Custd\AppRealtime\AppRealtimeChannelTarget;
use HaakCo\Custd\AppRealtime\AppRealtimeError;
use HaakCo\Custd\AppRealtime\AppRealtimeOptions;
use HaakCo\Custd\AppRealtime\WebSocketFrame;
use PHPUnit\Framework\TestCase;

final class AppPushSubscriberTest extends TestCase
{
    /** @var resource|null */
    private mixed $serverProcess = null;
    /** @var resource|null */
    private mixed $serverStdin = null;
    /** @var resource|null */
    private mixed $serverStdout = null;
    private string $stdoutBuffer = '';
    private int $port = 0;

    protected function setUp(): void
    {
        $descriptors = [
            0 => ['pipe', 'r'],
            1 => ['pipe', 'w'],
            2 => ['pipe', 'w'],
        ];
        $command = [PHP_BINARY, __DIR__ . '/ws-test-server.php'];
        $pipes = [];
        $process = proc_open($command, $descriptors, $pipes);
        self::assertIsResource($process);

        $this->serverProcess = $process;
        $this->serverStdin = $pipes[0];
        $this->serverStdout = $pipes[1];
        stream_set_blocking($this->serverStdout, false);

        $listening = $this->waitForEvent(
            static fn (array $e): bool => ($e['event'] ?? null) === 'listening',
            3.0,
        );
        self::assertIsInt($listening['port'] ?? null);
        $this->port = $listening['port'];
    }

    protected function tearDown(): void
    {
        if (is_resource($this->serverStdin)) {
            $this->sendCommand(['cmd' => 'quit']);
            fclose($this->serverStdin);
            $this->serverStdin = null;
        }
        if (is_resource($this->serverStdout)) {
            fclose($this->serverStdout);
            $this->serverStdout = null;
        }
        if (is_resource($this->serverProcess)) {
            proc_terminate($this->serverProcess);
            proc_close($this->serverProcess);
            $this->serverProcess = null;
        }
    }

    public function testConnectsReadySubscribesAndDeliversChannelChanges(): void
    {
        $this->configure(['heartbeatSeconds' => 25, 'maxSubscriptions' => 8, 'subscribeRevision' => 42]);

        $readyCalls = [];
        $pushedCalls = [];
        $changedCalls = [];

        $subscriber = new AppPushSubscriber($this->wsUrl(), $this->fastOptions());
        $subscriber
            ->onReady(static function (float $heartbeat, ?int $maxSubs) use (&$readyCalls): void {
                $readyCalls[] = [$heartbeat, $maxSubs];
            })
            ->onPushed(static function (string $channel, bool $on) use (&$pushedCalls): void {
                $pushedCalls[] = [$channel, $on];
            })
            ->onChanged(static function (AppRealtimeChannelEvent $event) use (&$changedCalls): void {
                $changedCalls[] = $event;
            });

        $subName = $subscriber->watchChannel(new AppRealtimeChannelTarget(
            'run.42',
            static fn (): AppRealtimeGrant => self::grant('grant-1', 60.0),
        ));

        self::assertSame('c1', $subName);

        $this->pumpUntil($subscriber, static function () use (&$changedCalls): bool {
            return count($changedCalls) >= 1;
        }, 2.0);

        self::assertTrue($subscriber->isConnected());
        self::assertTrue($subscriber->isReady());
        self::assertSame([[25.0, 8]], $readyCalls);
        self::assertSame([['run.42', true]], $pushedCalls);
        self::assertSame('run.42', $changedCalls[0]->channel);
        self::assertSame(AppRealtimeChannelEvent::REASON_SUBSCRIBED, $changedCalls[0]->reason);
        self::assertSame(42, $changedCalls[0]->revision);

        $connected = $this->waitForEvent(static fn (array $e): bool => ($e['event'] ?? null) === 'connected', 1.0);
        self::assertSame('GET /api/v1/realtime HTTP/1.1', $connected['request']);

        $helloEvent = $this->waitForClientJson('hello', 1.0);
        self::assertTrue($helloEvent['masked']);
        self::assertSame(['type' => 'hello', 'mode' => 'app', 'grant' => 'grant-1'], $helloEvent['json']);

        $subscribeEvent = $this->waitForClientJson('subscribe', 1.0);
        self::assertTrue($subscribeEvent['masked']);
        self::assertSame([
            'type' => 'subscribe',
            'subscription' => 'c1',
            'channel' => 'run.42',
            'grant' => 'grant-1',
        ], $subscribeEvent['json']);

        $this->sendCommand([
            'cmd' => 'send_fragmented',
            'payload' => json_encode([
                'type' => 'channel.changed',
                'subscription' => 'c1',
                'channel' => 'run.42',
                'revision' => 43,
            ], JSON_THROW_ON_ERROR),
        ]);

        $this->pumpUntil($subscriber, static function () use (&$changedCalls): bool {
            return count($changedCalls) >= 2;
        }, 2.0);
        self::assertSame(AppRealtimeChannelEvent::REASON_PUSHED, $changedCalls[1]->reason);
        self::assertSame(43, $changedCalls[1]->revision);

        $subscriber->close();
    }

    public function testRepliesToServerPingControlFrameWithMaskedPong(): void
    {
        $this->configure(['heartbeatSeconds' => 30]);
        $subscriber = new AppPushSubscriber($this->wsUrl(), $this->fastOptions());
        $subscriber->watchChannel(new AppRealtimeChannelTarget(
            'run.ping',
            static fn (): AppRealtimeGrant => self::grant('grant-ping', 60.0),
        ));

        $this->pumpUntil($subscriber, static fn (): bool => $subscriber->isReady(), 2.0);

        $this->sendCommand(['cmd' => 'send_ping', 'payload' => 'srv-ping']);

        $deadline = microtime(true) + 2.0;
        $pongEvent = null;
        while (microtime(true) < $deadline) {
            $subscriber->tick(0.02);
            $event = $this->pollEvent();
            if ($event !== null && ($event['event'] ?? null) === 'client_frame' && ($event['opcode'] ?? null) === WebSocketFrame::OPCODE_PONG) {
                $pongEvent = $event;
                break;
            }
        }

        self::assertNotNull($pongEvent, 'Expected client to reply to server PING with PONG.');
        self::assertTrue($pongEvent['masked']);
        self::assertSame('srv-ping', $pongEvent['payload']);

        $subscriber->close();
    }

    public function testSendsIdleHeartbeatPingAndStaysConnectedOnPong(): void
    {
        $this->configure(['heartbeatSeconds' => 0.15, 'autoPongJson' => true]);

        $closed = [];
        $subscriber = new AppPushSubscriber($this->wsUrl(), $this->fastOptions(answerTimeoutSeconds: 0.4));
        $subscriber->onClose(static function (int $code, string $reason) use (&$closed): void {
            $closed[] = [$code, $reason];
        });
        $subscriber->watchChannel(new AppRealtimeChannelTarget(
            'run.hb',
            static fn (): AppRealtimeGrant => self::grant('grant-hb', 60.0),
        ));

        $this->pumpUntil($subscriber, static fn (): bool => $subscriber->isReady(), 2.0);

        $pingSeen = false;
        $deadline = microtime(true) + 1.5;
        while (microtime(true) < $deadline && !$pingSeen) {
            $subscriber->tick(0.02);
            while (($event = $this->pollEvent()) !== null) {
                if (($event['event'] ?? null) === 'client_frame' && ($event['opcode'] ?? null) === WebSocketFrame::OPCODE_TEXT) {
                    $decoded = json_decode((string) $event['payload'], true);
                    if (is_array($decoded) && ($decoded['type'] ?? null) === 'ping') {
                        self::assertTrue($event['masked']);
                        $pingSeen = true;
                        break;
                    }
                }
            }
        }

        self::assertTrue($pingSeen, 'Expected idle heartbeat ping frame.');

        // Wait past answerTimeoutSeconds; socket should stay open because server replied pong.
        $subscriber->run(0.5);
        self::assertTrue($subscriber->isConnected());
        self::assertTrue($subscriber->isReady());
        self::assertSame([], $closed);

        $subscriber->close();
    }

    public function testDisconnectsBlackholedSocketAndReconnects(): void
    {
        $this->configure(['heartbeatSeconds' => 0.12, 'autoPongJson' => false]);

        $closed = [];
        $pushed = [];
        $readyCount = 0;

        $subscriber = new AppPushSubscriber($this->wsUrl(), $this->fastOptions(
            answerTimeoutSeconds: 0.15,
            minRetrySeconds: 0.05,
            maxRetrySeconds: 0.1,
        ));
        $subscriber
            ->onClose(static function (int $code, string $reason) use (&$closed): void {
                $closed[] = [$code, $reason];
            })
            ->onPushed(static function (string $channel, bool $on) use (&$pushed): void {
                $pushed[] = [$channel, $on];
            })
            ->onReady(static function () use (&$readyCount): void {
                $readyCount += 1;
            });

        $subscriber->watchChannel(new AppRealtimeChannelTarget(
            'run.blackhole',
            static fn (): AppRealtimeGrant => self::grant('grant-bh', 60.0),
        ));

        $this->pumpUntil($subscriber, static function () use (&$closed, &$readyCount): bool {
            return $closed !== [] && $readyCount >= 2;
        }, 3.0);

        self::assertSame(AppPushSubscriber::CLOSE_TRY_AGAIN_LATER, $closed[0][0]);
        self::assertSame('heartbeat timeout', $closed[0][1]);
        self::assertContains(['run.blackhole', false], $pushed);
        self::assertGreaterThanOrEqual(2, $readyCount);

        $subscriber->close();
    }

    public function testRenewsGrantBeforeExpiry(): void
    {
        $this->configure(['heartbeatSeconds' => 30]);

        $grantCalls = 0;
        $subscriber = new AppPushSubscriber($this->wsUrl(), $this->fastOptions(grantReuseMarginSeconds: 0.05));
        $subscriber->watchChannel(new AppRealtimeChannelTarget(
            'run.renew',
            static function () use (&$grantCalls): AppRealtimeGrant {
                $grantCalls += 1;

                return self::grant("grant-{$grantCalls}", $grantCalls === 1 ? 0.35 : 60.0);
            },
        ));

        $renewSeen = false;
        $renewToken = null;
        $deadline = microtime(true) + 2.5;
        while (microtime(true) < $deadline && !$renewSeen) {
            $subscriber->tick(0.02);
            while (($event = $this->pollEvent()) !== null) {
                if (($event['event'] ?? null) === 'client_frame' && ($event['opcode'] ?? null) === WebSocketFrame::OPCODE_TEXT) {
                    $decoded = json_decode((string) $event['payload'], true);
                    if (is_array($decoded) && ($decoded['type'] ?? null) === 'renew') {
                        self::assertTrue($event['masked']);
                        $renewSeen = true;
                        $renewToken = $decoded['grant'] ?? null;
                        break;
                    }
                }
            }
        }

        self::assertTrue($renewSeen, 'Expected renew frame at ~80% of grant lifetime.');
        self::assertSame('grant-2', $renewToken);
        self::assertSame(2, $grantCalls);

        $subscriber->close();
    }

    public function testHandlesErrorAndRefusedFramesAndRecoversFromExpiredGrant(): void
    {
        $this->configure(['heartbeatSeconds' => 30]);

        $grantCalls = 0;
        $errors = [];
        $pushed = [];

        $subscriber = new AppPushSubscriber($this->wsUrl(), $this->fastOptions(
            minRetrySeconds: 0.05,
            maxRetrySeconds: 0.1,
        ));
        $subscriber
            ->onError(static function (AppRealtimeError $error) use (&$errors): void {
                $errors[] = $error;
            })
            ->onPushed(static function (string $channel, bool $on) use (&$pushed): void {
                $pushed[] = [$channel, $on];
            });

        $subscriber->watchChannel(new AppRealtimeChannelTarget(
            'run.err',
            static function () use (&$grantCalls): AppRealtimeGrant {
                $grantCalls += 1;

                return self::grant("grant-{$grantCalls}", 60.0);
            },
        ));

        $this->pumpUntil($subscriber, static function () use (&$pushed): bool {
            return $pushed !== [];
        }, 2.0);

        $this->sendCommand([
            'cmd' => 'send_text',
            'payload' => json_encode([
                'type' => 'error',
                'code' => 'server_warn',
                'message' => 'temporary notice',
                'subscription' => 'c1',
            ], JSON_THROW_ON_ERROR),
        ]);
        $this->sendCommand([
            'cmd' => 'send_text',
            'payload' => json_encode([
                'type' => 'refused',
                'subscription' => 'c1',
                'code' => 'grant_expired',
            ], JSON_THROW_ON_ERROR),
        ]);

        $this->pumpUntil($subscriber, static function () use (&$grantCalls, &$errors): bool {
            return $grantCalls >= 2 && count($errors) >= 2;
        }, 2.0);

        self::assertSame('server_warn', $errors[0]->code);
        self::assertSame('temporary notice', $errors[0]->message);
        self::assertSame('run.err', $errors[0]->channel);
        self::assertSame('grant_expired', $errors[1]->code);
        self::assertContains(['run.err', false], $pushed);

        $subscriber->close();
    }

    public function testReconnectsWithFreshGrantAfterCloseRefused1008(): void
    {
        $this->configure(['heartbeatSeconds' => 30, 'closeOnHello' => AppPushSubscriber::CLOSE_REFUSED]);

        $grantCalls = 0;
        $closed = [];
        $readyCount = 0;

        $subscriber = new AppPushSubscriber($this->wsUrl(), $this->fastOptions(
            minRetrySeconds: 0.05,
            maxRetrySeconds: 0.1,
        ));
        $subscriber
            ->onClose(static function (int $code) use (&$closed): void {
                $closed[] = $code;
            })
            ->onReady(static function () use (&$readyCount): void {
                $readyCount += 1;
            });

        $subscriber->watchChannel(new AppRealtimeChannelTarget(
            'run.1008',
            static function () use (&$grantCalls): AppRealtimeGrant {
                $grantCalls += 1;

                return self::grant("grant-{$grantCalls}", 60.0);
            },
        ));

        $this->pumpUntil($subscriber, static function () use (&$readyCount): bool {
            return $readyCount >= 1;
        }, 2.5);

        self::assertSame([AppPushSubscriber::CLOSE_REFUSED], $closed);
        self::assertSame(2, $grantCalls);
        self::assertTrue($subscriber->isReady());

        $subscriber->close();
    }

    public function testUnwatchAndCloseSendUnsubscribeAndCleanCloseFrame(): void
    {
        $this->configure(['heartbeatSeconds' => 30]);

        $pushed = [];
        $subscriber = new AppPushSubscriber($this->wsUrl(), $this->fastOptions());
        $subscriber->onPushed(static function (string $channel, bool $on) use (&$pushed): void {
            $pushed[] = [$channel, $on];
        });

        $subName = $subscriber->watchChannel(new AppRealtimeChannelTarget(
            'run.close',
            static fn (): AppRealtimeGrant => self::grant('grant-close', 60.0),
        ));

        $this->pumpUntil($subscriber, static function () use (&$pushed): bool {
            return $pushed !== [];
        }, 2.0);
        $subscriber->unwatchChannel($subName);

        self::assertFalse($subscriber->isConnected());
        self::assertSame(0, $subscriber->watchedCount());

        $unsub = $this->waitForClientJson('unsubscribe', 1.0);
        self::assertSame(['type' => 'unsubscribe', 'subscription' => 'c1'], $unsub['json']);

        $closeEvent = $this->waitForEvent(
            static fn (array $e): bool => ($e['event'] ?? null) === 'client_frame' && ($e['opcode'] ?? null) === WebSocketFrame::OPCODE_CLOSE,
            1.0,
        );
        self::assertTrue($closeEvent['masked']);
        self::assertSame(AppPushSubscriber::CLOSE_NORMAL, $closeEvent['closeCode']);
    }

    private function wsUrl(): string
    {
        return "ws://127.0.0.1:{$this->port}" . AppPushSubscriber::PATH;
    }

    private function fastOptions(
        float $answerTimeoutSeconds = 2.0,
        float $minRetrySeconds = 0.05,
        float $maxRetrySeconds = 0.2,
        float $grantReuseMarginSeconds = 0.1,
    ): AppRealtimeOptions {
        return new AppRealtimeOptions(
            connectTimeoutSeconds: 2.0,
            answerTimeoutSeconds: $answerTimeoutSeconds,
            minRetrySeconds: $minRetrySeconds,
            maxRetrySeconds: $maxRetrySeconds,
            random: static fn (): float => 0.5,
            grantReuseMarginSeconds: $grantReuseMarginSeconds,
        );
    }

    private static function grant(string $token, float $ttlSeconds): AppRealtimeGrant
    {
        $ts = microtime(true) + $ttlSeconds;
        $dt = \DateTimeImmutable::createFromFormat('U.u', sprintf('%.6f', $ts));
        self::assertInstanceOf(\DateTimeImmutable::class, $dt);

        return new AppRealtimeGrant($token, $dt->format('Y-m-d\TH:i:s.u\Z'));
    }

    /**
     * @param array<string, mixed> $settings
     */
    private function configure(array $settings): void
    {
        $this->sendCommand(['cmd' => 'config', ...$settings]);
        $this->waitForEvent(static fn (array $e): bool => ($e['event'] ?? null) === 'configured', 2.0);
    }

    /**
     * @param array<string, mixed> $command
     */
    private function sendCommand(array $command): void
    {
        if (!is_resource($this->serverStdin)) {
            return;
        }
        fwrite($this->serverStdin, json_encode($command, JSON_THROW_ON_ERROR) . "\n");
        fflush($this->serverStdin);
    }

    /**
     * @param callable(): bool $done
     */
    private function pumpUntil(AppPushSubscriber $subscriber, callable $done, float $timeoutSeconds): void
    {
        $deadline = microtime(true) + $timeoutSeconds;
        while (microtime(true) < $deadline) {
            if ($done()) {
                return;
            }
            $subscriber->tick(0.02);
        }

        self::fail("Timed out after {$timeoutSeconds}s waiting for subscriber condition.");
    }

    /**
     * @return array{masked: bool, json: array<string, mixed>}
     */
    private function waitForClientJson(string $type, float $timeoutSeconds): array
    {
        $deadline = microtime(true) + $timeoutSeconds;
        while (microtime(true) < $deadline) {
            $event = $this->pollEvent();
            if ($event === null) {
                usleep(5_000);
                continue;
            }
            if (($event['event'] ?? null) !== 'client_frame' || ($event['opcode'] ?? null) !== WebSocketFrame::OPCODE_TEXT) {
                continue;
            }
            $decoded = json_decode((string) $event['payload'], true);
            if (is_array($decoded) && ($decoded['type'] ?? null) === $type) {
                return ['masked' => (bool) $event['masked'], 'json' => $decoded];
            }
        }

        self::fail("Timed out waiting for client JSON frame of type '{$type}'.");
    }

    /**
     * @param callable(array<string, mixed>): bool $predicate
     * @return array<string, mixed>
     */
    private function waitForEvent(callable $predicate, float $timeoutSeconds): array
    {
        $deadline = microtime(true) + $timeoutSeconds;
        while (microtime(true) < $deadline) {
            $event = $this->pollEvent();
            if ($event === null) {
                usleep(5_000);
                continue;
            }
            if ($predicate($event)) {
                return $event;
            }
        }

        self::fail("Timed out waiting for test server event.");
    }

    /**
     * @return array<string, mixed>|null
     */
    private function pollEvent(): ?array
    {
        if (!is_resource($this->serverStdout)) {
            return null;
        }
        $chunk = fread($this->serverStdout, 65536);
        if (is_string($chunk) && $chunk !== '') {
            $this->stdoutBuffer .= $chunk;
        }
        $nl = strpos($this->stdoutBuffer, "\n");
        if ($nl === false) {
            return null;
        }
        $line = trim(substr($this->stdoutBuffer, 0, $nl));
        $this->stdoutBuffer = substr($this->stdoutBuffer, $nl + 1);
        if ($line === '') {
            return null;
        }
        $decoded = json_decode($line, true);

        return is_array($decoded) ? $decoded : null;
    }
}
