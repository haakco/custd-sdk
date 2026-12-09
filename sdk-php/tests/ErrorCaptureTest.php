<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\ErrorTracking\CaptureEvent;
use HaakCo\Custd\ErrorTracking\CaptureOutcome;
use HaakCo\Custd\ErrorTracking\CaptureRequest;
use HaakCo\Custd\ErrorTracking\Client;
use HaakCo\Custd\ErrorTracking\Config;
use HaakCo\Custd\ErrorTracking\DeliveryRequest;
use PHPUnit\Framework\TestCase;

final class ErrorCaptureTest extends TestCase
{
    public function test_native_envelope_omits_messages_arguments_and_absolute_paths(): void
    {
        $delivery = null;
        $client = new Client(
            new Config('https://errors.example.test', 'site_pk_'.str_repeat('Az_-', 12), 'test', 'awthy@1.0.14'),
            function (DeliveryRequest $request) use (&$delivery): int {
                $delivery = $request;

                return 200;
            },
        );
        $result = $client->captureException(new CaptureRequest(new \RuntimeException('password=do-not-send')));
        self::assertSame(CaptureOutcome::Accepted, $result->outcome);
        self::assertInstanceOf(DeliveryRequest::class, $delivery);
        self::assertSame('https://errors.example.test/api/v1/errors/api/1/envelope/', $delivery->url);
        [$header, $item, $event] = array_map(static fn (string $line): array => json_decode($line, true, flags: JSON_THROW_ON_ERROR), explode("\n", $delivery->body));
        self::assertSame(['type' => 'event'], $item);
        self::assertSame('custd.php', $event['sdk']['name']);
        self::assertSame('RuntimeException', $event['exception']['values'][0]['type']);
        self::assertSame($header['event_id'], $event['event_id']);
        foreach (['do-not-send', 'password', __DIR__, '"args"', '"value"', '"request"'] as $forbidden) {
            self::assertStringNotContainsString($forbidden, $delivery->body);
        }
    }

    public function test_code_basenames_are_decoded_after_private_path_and_query_are_removed(): void
    {
        $body = '';
        $client = new Client(
            new Config('https://errors.example.test', 'site_pk_'.str_repeat('Az_-', 12), 'test'),
            function (DeliveryRequest $request) use (&$body): int {
                $body = $request->body;

                return 200;
            },
        );
        $error = new \ErrorException('private message', 0, E_ERROR, 'https://private.example/account/%5Bid%5D+Page.php?token=do-not-send', 12);
        self::assertSame(CaptureOutcome::Accepted, $client->captureException(new CaptureRequest($error))->outcome);
        self::assertStringContainsString('[id]+Page.php', $body);
        foreach (['private.example', '/account/', 'do-not-send', 'private message'] as $forbidden) {
            self::assertStringNotContainsString($forbidden, $body);
        }
        $unsafe = new \ErrorException('', 0, E_ERROR, 'https://private.example/%2Fsecret.php', 12);
        $client->captureException(new CaptureRequest($unsafe));
        self::assertStringNotContainsString('secret.php', $body);
    }

    public function test_transport_failure_is_isolated_and_capture_count_is_bounded(): void
    {
        $attempts = 0;
        $client = new Client(
            new Config('https://errors.example.test', 'site_pk_'.str_repeat('a', 48), 'test'),
            function (DeliveryRequest $request) use (&$attempts): int {
                $attempts++;
                throw new \RuntimeException('private transport response');
            }
        );
        for ($attempt = 0; $attempt < 20; $attempt++) {
            self::assertSame(CaptureOutcome::Unavailable, $client->captureException(new CaptureRequest(new \RuntimeException()))->outcome);
        }
        self::assertSame(CaptureOutcome::Limited, $client->captureException(new CaptureRequest(new \RuntimeException()))->outcome);
        self::assertSame(20, $attempts);
    }

    public function test_relay_event_is_sent_with_the_relays_own_site_key_and_environment(): void
    {
        $body = '';
        $client = new Client(
            new Config('https://errors.example.test', 'site_pk_'.str_repeat('a', 48), 'production'),
            function (DeliveryRequest $request) use (&$body): int {
                $body = $request->body;

                return 200;
            },
        );
        $fixture = json_decode((string) file_get_contents(__DIR__.'/../../contract-fixtures/error-capture-relay.json'), true, flags: JSON_THROW_ON_ERROR);
        $fixture['environment'] = 'spoofed';

        self::assertSame(CaptureOutcome::Accepted, $client->captureEvent(CaptureEvent::fromArray($fixture))->outcome);
        [$header, , $event] = array_map(static fn (string $line): array => json_decode($line, true, flags: JSON_THROW_ON_ERROR), explode("\n", $body));
        self::assertStringContainsString('site_pk_', $header['dsn']);
        self::assertSame('javascript', $event['platform']);
        self::assertSame('production', $event['environment']);
        self::assertSame('1.0.0', $event['release']);
        self::assertSame('TypeError', $event['exception']['values'][0]['type']);
        self::assertFalse($event['exception']['values'][0]['mechanism']['handled']);
        self::assertSame($fixture['frames'], $event['exception']['values'][0]['stacktrace']['frames']);
    }

    /** @param array<string, mixed> $change */
    #[\PHPUnit\Framework\Attributes\DataProvider('unsafeRelayEvents')]
    public function test_relay_event_refuses_unknown_fields_and_unsafe_values(array $change): void
    {
        $fixture = json_decode((string) file_get_contents(__DIR__.'/../../contract-fixtures/error-capture-relay.json'), true, flags: JSON_THROW_ON_ERROR);

        $this->expectException(\InvalidArgumentException::class);
        CaptureEvent::fromArray([...$fixture, ...$change]);
    }

    /** @return array<string, array{array<string, mixed>}> */
    public static function unsafeRelayEvents(): array
    {
        return [
            'unknown field' => [['message' => 'private']],
            'absolute path' => [['frames' => [['filename' => '/srv/app/secret.js', 'lineno' => 1]]]],
            'unknown frame field' => [['frames' => [['filename' => 'a.js', 'lineno' => 1, 'context' => 'x']]]],
            'wrong type' => [['exceptionType' => ['TypeError']]],
            'unknown mode' => [['mode' => 'fatal']],
            'unknown platform' => [['platform' => 'php']],
            'missing environment' => [['environment' => null]],
        ];
    }
}
