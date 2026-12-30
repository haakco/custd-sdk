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
        self::assertEquals($fixture['frames'], $event['exception']['values'][0]['stacktrace']['frames']);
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
            'unknown field' => [['details' => 'private']],
            'message of a wrong type' => [['message' => ['private']]],
            'message over 1024 characters' => [['message' => str_repeat('é', 1025)]],
            'absolute path' => [['frames' => [['filename' => '/srv/app/secret.js', 'lineno' => 1]]]],
            'wrong own-code mark' => [['frames' => [['filename' => 'a.js', 'lineno' => 1, 'in_app' => 'yes']]]],
            'unknown frame field' => [['frames' => [['filename' => 'a.js', 'lineno' => 1, 'context' => 'x']]]],
            'wrong type' => [['exceptionType' => ['TypeError']]],
            'unknown mode' => [['mode' => 'fatal']],
            'unknown platform' => [['platform' => 'php']],
            'missing environment' => [['environment' => null]],
        ];
    }

    public function test_refills_capture_budget_and_supports_message_and_repo_relative_frames(): void
    {
        $clock = 1000.0;
        $lastBody = '';
        $client = new Client(
            new Config(
                'https://errors.example.test',
                'site_pk_'.str_repeat('a', 48),
                'production',
                '1.2.3',
                '/workspace/app',
                20,
                function () use (&$clock): float {
                    return $clock;
                },
                includeErrorMessage: true,
            ),
            function (DeliveryRequest $request) use (&$lastBody): int {
                $lastBody = $request->body;

                return 202;
            },
        );
        for ($i = 0; $i < 20; $i++) {
            self::assertSame(CaptureOutcome::Accepted, $client->captureMessage('burst')->outcome);
        }
        self::assertSame(CaptureOutcome::Limited, $client->captureMessage('capped')->outcome);
        $clock += 6.0;
        $traceId = '0123456789abcdef0123456789abcdef';
        $spanId = '0123456789abcdef';
        self::assertSame(
            CaptureOutcome::Accepted,
            $client->captureMessage('recovered', 'warning', null, $traceId, $spanId, 'abcdef1234567', ['flow' => 'pay'])->outcome,
        );
        self::assertStringContainsString('"message":"recovered"', $lastBody);
        self::assertStringContainsString($traceId, $lastBody);
        self::assertStringContainsString('"values":[]', $lastBody);

        $error = new \ErrorException('boom', 0, E_ERROR, '/workspace/app/src/Billing/Charge.php', 55);
        self::assertSame(CaptureOutcome::Accepted, $client->captureException(new CaptureRequest($error))->outcome);
        self::assertStringContainsString('src\/Billing\/Charge.php', $lastBody);
        self::assertStringNotContainsString('\/workspace', $lastBody);
    }

    /** @return array<string, mixed> The event sent for an error raised in $file. */
    private static function capture(string $file, ?string $repoRoot, ?string $commit, ?string $repoPath): array
    {
        $body = '';
        $client = Client::fromEnv(
            'https://errors.example.test',
            'site_pk_'.str_repeat('a', 48),
            repoRoot: $repoRoot,
            transport: static function (DeliveryRequest $request) use (&$body): int {
                $body = $request->body;

                return 202;
            },
            commit: $commit,
            repoPath: $repoPath,
        );
        self::assertSame(CaptureOutcome::Accepted, $client->captureException(new CaptureRequest(new \ErrorException('', 0, E_ERROR, $file, 5)))->outcome);

        return json_decode(explode("\n", $body)[2], true, flags: JSON_THROW_ON_ERROR);
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('repositoryPaths')]
    public function test_a_raised_error_has_its_repository_path_and_commit(string $file, ?string $repoRoot, ?string $repoPath, string $expected): void
    {
        $commit = str_repeat('0a1b', 10);
        $event = self::capture($file, $repoRoot, $commit, $repoPath);
        $frames = $event['exception']['values'][0]['stacktrace']['frames'];
        self::assertSame($expected, $frames[array_key_last($frames)]['filename']);
        self::assertArrayNotHasKey('function', $frames[array_key_last($frames)], 'the place that made this error is not the place it names');
        self::assertSame(self::class.'->'.__FUNCTION__, $frames[array_key_last($frames) - 1]['function']);
        self::assertSame(['commit' => $commit], $event['tags']);
    }

    /** @return iterable<string, array{string, ?string, ?string, string}> */
    public static function repositoryPaths(): iterable
    {
        yield 'without a root' => ['/workspace/app/src/Charge.php', null, 'api', 'Charge.php'];
        yield 'inside the root' => ['/workspace/app/src/Charge.php', '/workspace/app/', null, 'src/Charge.php'];
        yield 'with a repository path' => ['/workspace/app/src/Charge.php', '/workspace/app', 'apps/api/', 'apps/api/src/Charge.php'];
        yield 'outside the root' => ['/workspace/app-two/Charge.php', '/workspace/app', 'api', 'Charge.php'];
        yield 'Windows path' => ['C:\\work\\app\\src\\Charge.php', 'C:\\work\\app', 'api', 'api/src/Charge.php'];
        yield 'parent repository path is ignored' => ['/workspace/app/src/Charge.php', '/workspace/app', '../api', 'src/Charge.php'];
        yield 'absolute repository path is ignored' => ['/workspace/app/src/Charge.php', '/workspace/app', '/api', 'src/Charge.php'];
        yield 'unsafe folder keeps the base name' => ['/workspace/app/my folder/Charge.php', '/workspace/app', 'api', 'Charge.php'];
        yield 'long path keeps the base name' => ['/workspace/app/'.str_repeat('a/', 130).'Charge.php', '/workspace/app', 'api', 'Charge.php'];
    }

    /** @return list<array<string, mixed>> The frames sent for an error, newest first. */
    private static function frames(\Throwable $error, ?string $repoRoot): array
    {
        $body = '';
        $client = new Client(
            new Config('https://errors.example.test', 'site_pk_'.str_repeat('a', 48), 'test', repoRoot: $repoRoot),
            static function (DeliveryRequest $request) use (&$body): int {
                $body = $request->body;

                return 202;
            },
        );
        self::assertSame(CaptureOutcome::Accepted, $client->captureException(new CaptureRequest($error))->outcome);
        self::assertStringNotContainsString(dirname(__DIR__), $body);

        return array_reverse(json_decode(explode("\n", $body)[2], true, flags: JSON_THROW_ON_ERROR)['exception']['values'][0]['stacktrace']['frames']);
    }

    public function test_each_frame_has_the_function_that_ran_there_and_whether_it_is_own_code(): void
    {
        $place = static fn (array $frame): array => array_intersect_key($frame, ['filename' => 1, 'function' => 1, 'in_app' => 1]);
        $own = ['filename' => 'tests/Fixtures/Raises.php', 'in_app' => true];
        $raises = new Fixtures\Raises();
        $root = dirname(__DIR__);
        $class = Fixtures\Raises::class;

        self::assertSame([...$own, 'function' => $class.'->own'], self::sorted($place(self::frames($raises->caught('own'), $root)[0])));
        self::assertSame([...$own, 'function' => $class.'->inPhp'], self::sorted($place(self::frames($raises->caught('inPhp'), $root)[0])));
        self::assertSame([...$own, 'function' => $class.'->warning'], self::sorted($place(self::frames($raises->caught('warning'), $root)[0])));
        self::assertMatchesRegularExpression('/^'.preg_quote($class, '/').'(?:::inClosure|->\{closure\})$/', self::frames($raises->caught('inClosure'), $root)[0]['function']);
        self::assertSame('class@anonymous->run', self::frames($raises->caught('inAnonymousClass'), $root)[0]['function']);
        $phpunit = array_filter(self::frames($raises->caught('own'), $root), static fn (array $frame): bool => $frame['filename'] === 'vendor/phpunit/phpunit/src/Framework/TestCase.php' || $frame['filename'] === 'TestCase.php');
        self::assertNotSame([], $phpunit);
        foreach ($phpunit as $frame) {
            self::assertFalse($frame['in_app']);
        }
        self::assertArrayNotHasKey('in_app', self::frames($raises->caught('own'), null)[0], 'without a root nothing tells own code');
    }

    /**
     * @param array<string, mixed> $frame
     * @return array<string, mixed>
     */
    private static function sorted(array $frame): array
    {
        return ['filename' => $frame['filename'], 'in_app' => $frame['in_app'], 'function' => $frame['function']];
    }

    public function test_a_relayed_frame_keeps_its_function_and_own_code_mark(): void
    {
        $body = '';
        $client = new Client(new Config('https://errors.example.test', 'site_pk_'.str_repeat('a', 48), 'test'), static function (DeliveryRequest $request) use (&$body): int {
            $body = $request->body;

            return 202;
        });
        $frames = [['filename' => 'src/case.ts', 'lineno' => 1, 'function' => 'Case.#close', 'in_app' => false]];
        $event = CaptureEvent::fromArray([...self::fixture('error-capture-relay.json'), 'frames' => $frames]);

        self::assertSame(CaptureOutcome::Accepted, $client->captureEvent($event)->outcome);
        self::assertSame($frames, json_decode(explode("\n", $body)[2], true, flags: JSON_THROW_ON_ERROR)['exception']['values'][0]['stacktrace']['frames']);
    }

    public function test_a_malformed_commit_is_ignored_and_a_relayed_event_has_no_commit(): void
    {
        self::assertArrayNotHasKey('tags', self::capture('/workspace/app/a.php', null, 'main', null));

        $body = '';
        $relay = new Client(
            new Config('https://errors.example.test', 'site_pk_'.str_repeat('a', 48), 'test', commit: str_repeat('a', 40), repoPath: 'api'),
            static function (DeliveryRequest $request) use (&$body): int {
                $body = $request->body;

                return 202;
            },
        );
        $event = json_decode((string) file_get_contents(__DIR__.'/../../contract-fixtures/error-capture-relay.json'), true, flags: JSON_THROW_ON_ERROR);
        self::assertSame(CaptureOutcome::Accepted, $relay->captureEvent(CaptureEvent::fromArray($event))->outcome);
        self::assertStringNotContainsString('commit', $body);
    }

    public function test_a_chain_with_long_paths_is_sent_with_its_newest_frames(): void
    {
        $folder = '/workspace/app/'.str_repeat('long-folder-name/', 12);
        $trace = array_map(static fn (int $line): array => ['file' => $folder.'Caller.php', 'line' => $line, 'function' => 'call'], range(2, 24));
        $error = null;
        for ($depth = 0; $depth < 4; $depth++) {
            $error = new \ErrorException('', 0, E_ERROR, $folder.'Raised.php', 1, $error);
            (new \ReflectionProperty(\Exception::class, 'trace'))->setValue($error, $trace);
        }
        $body = '';
        $client = new Client(
            new Config('https://errors.example.test', 'site_pk_'.str_repeat('a', 48), 'test', repoRoot: '/workspace/app'),
            static function (DeliveryRequest $request) use (&$body): int {
                $body = $request->body;

                return 202;
            },
        );

        self::assertSame(CaptureOutcome::Accepted, $client->captureException(new CaptureRequest($error))->outcome);
        self::assertLessThanOrEqual(16_384, strlen($body));
        $exceptions = json_decode(explode("\n", $body)[2], true, flags: JSON_THROW_ON_ERROR)['exception']['values'];
        self::assertCount(4, $exceptions);
        foreach ($exceptions as $exception) {
            self::assertSame(range(8, 1), array_column($exception['stacktrace']['frames'], 'lineno'));
        }
    }

    public function test_from_env_uses_defaults_and_requires_write_key(): void
    {
        try {
            Config::fromEnv(env: []);
            self::fail('expected InvalidArgumentException');
        } catch (\InvalidArgumentException $e) {
            self::assertStringContainsString('CUSTD_ERROR_WRITE_KEY', $e->getMessage());
        }
        $key = 'site_pk_'.str_repeat('k', 48);
        $config = Config::fromEnv(env: [
            'CUSTD_ERROR_WRITE_KEY' => $key,
            'CUSTD_API_URL' => 'https://api.example.test',
        ]);
        self::assertSame('https://api.example.test', $config->origin);
        self::assertSame('production', $config->environment);
        self::assertStringContainsString($key, $config->dsn);
        $client = Client::fromEnv(
            includeErrorMessage: true,
            transport: static fn (DeliveryRequest $request): int => 202,
            env: ['CUSTD_ERROR_WRITE_KEY' => $key, 'CUSTD_API_URL' => 'https://api.example.test'],
        );
        self::assertSame(CaptureOutcome::Accepted, $client->captureMessage('ok')->outcome);
    }

    public function test_error_message_is_off_by_default_and_scrubbed_when_opted_in(): void
    {
        $lastBody = '';
        $transport = function (DeliveryRequest $request) use (&$lastBody): int {
            $lastBody = $request->body;

            return 202;
        };
        $raw = 'failed for alice@example.test Bearer eyJhbGciOiJIUzI1NiJ9.abc site_pk_'.str_repeat('x', 32).' password=supersecret order 123456789012';
        $defaultClient = new Client(new Config('https://errors.example.test', 'site_pk_'.str_repeat('m', 48), 'test'), $transport);
        self::assertSame(CaptureOutcome::Accepted, $defaultClient->captureException(new CaptureRequest(new \RuntimeException($raw)))->outcome);
        self::assertStringNotContainsString('"value"', $lastBody);
        self::assertStringNotContainsString('"message"', $lastBody);
        self::assertStringNotContainsString('alice@example.test', $lastBody);

        $optInClient = new Client(
            new Config('https://errors.example.test', 'site_pk_'.str_repeat('m', 48), 'test', includeErrorMessage: true),
            $transport,
        );
        self::assertSame(CaptureOutcome::Accepted, $optInClient->captureException(new CaptureRequest(new \RuntimeException($raw)))->outcome);
        $event = json_decode(explode("\n", $lastBody)[2], true, flags: JSON_THROW_ON_ERROR);
        $scrubbed = $event['exception']['values'][0]['value'];
        self::assertSame($scrubbed, $event['message']);
        foreach (['alice@example.test', 'eyJhbGciOiJIUzI1NiJ9', 'site_pk_', 'supersecret', '123456789012'] as $forbidden) {
            self::assertStringNotContainsString($forbidden, $scrubbed);
        }
        foreach (['[email]', '[redacted]', '[number]'] as $marker) {
            self::assertStringContainsString($marker, $scrubbed);
        }

        self::assertSame(CaptureOutcome::Accepted, $optInClient->captureException(new CaptureRequest(new \RuntimeException(str_repeat('a', 1500))))->outcome);
        $longEvent = json_decode(explode("\n", $lastBody)[2], true, flags: JSON_THROW_ON_ERROR);
        self::assertSame(1024, strlen($longEvent['exception']['values'][0]['value']));
    }

    public function test_relayed_message_is_scrubbed_again_and_sent_only_when_opted_in(): void
    {
        $fixture = self::fixture('error-capture-relay.json');
        $relayed = CaptureEvent::fromArray([...$fixture, 'message' => 'no route to alice@example.test']);

        $dropped = self::sentEvent(static fn (Client $client) => $client->captureEvent($relayed), includeErrorMessage: false);
        self::assertArrayNotHasKey('message', $dropped);
        self::assertArrayNotHasKey('value', $dropped['exception']['values'][0]);

        $sent = self::sentEvent(static fn (Client $client) => $client->captureEvent($relayed));
        self::assertSame('no route to [email]', $sent['message']);
        self::assertSame('no route to [email]', $sent['exception']['values'][0]['value']);

        foreach ([$fixture, [...$fixture, 'message' => '']] as $withoutText) {
            $event = self::sentEvent(static fn (Client $client) => $client->captureEvent(CaptureEvent::fromArray($withoutText)));
            self::assertArrayNotHasKey('message', $event);
            self::assertArrayNotHasKey('value', $event['exception']['values'][0]);
        }
        self::assertSame(str_repeat('é', 1024), CaptureEvent::fromArray([...$fixture, 'message' => str_repeat('é', 1024)])->message);
    }

    public function test_an_error_carries_the_trace_it_happened_in(): void
    {
        $fixture = self::fixture('error-capture-relay.json');
        $trace = ['trace' => ['trace_id' => $fixture['traceId'], 'span_id' => $fixture['spanId']]];
        $raise = static fn (?string $traceId) => self::sentEvent(static fn (Client $client) => $client->captureException(
            new CaptureRequest(new \RuntimeException('private'), traceId: $traceId, spanId: $fixture['spanId']),
        ));

        self::assertSame($trace, $raise($fixture['traceId'])['contexts']);
        self::assertArrayNotHasKey('contexts', $raise('user@example.test'));
        self::assertSame($trace, self::sentEvent(static fn (Client $client) => $client->captureEvent(CaptureEvent::fromArray($fixture)))['contexts']);
    }

    public function test_messages_redact_the_shared_examples_and_keep_diagnostic_text(): void
    {
        $fixture = self::fixture('error-message-redaction.json');
        foreach ($fixture['redacted'] as ['input' => $input, 'expected' => $expected]) {
            self::assertSame($expected, self::scrubbed($input));
            self::assertSame($expected, self::scrubbed($expected));
        }
        foreach ($fixture['secrets'] as ['input' => $input, 'absent' => $absent]) {
            self::assertStringNotContainsString($absent, self::scrubbed($input));
        }
        foreach ($fixture['unchanged'] as $input) {
            self::assertSame($input, self::scrubbed($input));
        }
    }

    public function test_scrubbing_stays_fast_on_hostile_messages(): void
    {
        $cpuSeconds = static fn (): float => ((array) getrusage())['ru_utime.tv_sec'] + ((array) getrusage())['ru_utime.tv_usec'] / 1_000_000;
        $started = $cpuSeconds();
        foreach (self::fixture('error-message-redaction.json')['hostileSeeds'] as $seed) {
            self::assertStringStartsWith('start', self::scrubbed('start '.str_repeat($seed, 4096)));
        }
        self::assertLessThan(2.0, $cpuSeconds() - $started);
    }

    public function test_a_cut_through_a_multi_byte_character_or_invalid_bytes_never_loses_the_report(): void
    {
        self::assertSame('a'.str_repeat('é', 511), self::scrubbed('a'.str_repeat('é', 1000)));
        self::assertSame(str_repeat('é', 512), self::scrubbed(str_repeat('é', 3000)));
        self::assertSame('a'.str_repeat('😀', 255), self::scrubbed('a'.str_repeat('😀', 2000)));
        self::assertSame("bad byte \u{FFFD} here", self::scrubbed("bad byte \xE9 here"));
    }

    /** @return array<string, mixed> */
    private static function fixture(string $name): array
    {
        return json_decode((string) file_get_contents(__DIR__.'/../../contract-fixtures/'.$name), true, flags: JSON_THROW_ON_ERROR);
    }

    /**
     * @param callable(Client): \HaakCo\Custd\ErrorTracking\CaptureResult $capture
     * @return array<string, mixed>
     */
    private static function sentEvent(callable $capture, bool $includeErrorMessage = true): array
    {
        $body = '';
        $client = new Client(
            new Config('https://errors.example.test', 'site_pk_'.str_repeat('a', 48), 'test', includeErrorMessage: $includeErrorMessage),
            static function (DeliveryRequest $request) use (&$body): int {
                $body = $request->body;

                return 202;
            },
        );
        self::assertSame(CaptureOutcome::Accepted, $capture($client)->outcome);

        return json_decode(explode("\n", $body)[2], true, flags: JSON_THROW_ON_ERROR);
    }

    private static function scrubbed(string $message): string
    {
        return self::sentEvent(static fn (Client $client) => $client->captureException(new CaptureRequest(new \RuntimeException($message))))['message'];
    }

    public function test_hash_user_key_and_user_key_hash_validation(): void
    {
        $hash = Client::hashUserKey('  alice@example.test  ');
        self::assertSame($hash, Client::hashUserKey('alice@example.test'));
        self::assertSame(1, preg_match('/^[a-f0-9]{64}$/D', $hash));
        self::assertStringNotContainsString('alice', $hash);
        self::assertSame('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', Client::hashUserKey('abc'));

        try {
            Client::hashUserKey('   ');
            self::fail('expected InvalidArgumentException');
        } catch (\InvalidArgumentException) {
            // expected
        }

        $sent = 0;
        $lastBody = '';
        $client = new Client(
            new Config('https://errors.example.test', 'site_pk_'.str_repeat('u', 48), 'test', includeErrorMessage: true),
            function (DeliveryRequest $request) use (&$sent, &$lastBody): int {
                $sent++;
                $lastBody = $request->body;

                return 202;
            },
        );
        self::assertSame(CaptureOutcome::Rejected, $client->captureException(new CaptureRequest(new \RuntimeException('boom'), userKeyHash: 'alice@example.test'))->outcome);
        self::assertSame(CaptureOutcome::Rejected, $client->captureMessage('hi', userKeyHash: 'NOTHEX')->outcome);
        self::assertSame(0, $sent);

        self::assertSame(CaptureOutcome::Accepted, $client->captureException(new CaptureRequest(new \RuntimeException('boom'), userKeyHash: $hash))->outcome);
        $event = json_decode(explode("\n", $lastBody)[2], true, flags: JSON_THROW_ON_ERROR);
        self::assertSame(['id' => $hash], $event['user']);
        self::assertStringNotContainsString('alice@example.test', $lastBody);

        self::assertSame(CaptureOutcome::Accepted, $client->captureMessage('hi', userKeyHash: $hash)->outcome);
        $msgEvent = json_decode(explode("\n", $lastBody)[2], true, flags: JSON_THROW_ON_ERROR);
        self::assertSame(['id' => $hash], $msgEvent['user']);
    }

    public function test_capture_message_is_default_off_and_scrubs_when_opted_in(): void
    {
        $sent = 0;
        $lastBody = '';
        $transport = function (DeliveryRequest $request) use (&$sent, &$lastBody): int {
            $sent++;
            $lastBody = $request->body;

            return 202;
        };
        $raw = 'failed for alice@example.test Bearer eyJhbGciOiJIUzI1NiJ9.abc site_pk_'.str_repeat('x', 32).' password=supersecret order 123456789012';
        $defaultClient = new Client(new Config('https://errors.example.test', 'site_pk_'.str_repeat('c', 48), 'test'), $transport);
        self::assertSame(CaptureOutcome::Rejected, $defaultClient->captureMessage($raw)->outcome);
        self::assertSame(0, $sent);

        $optInClient = new Client(
            new Config('https://errors.example.test', 'site_pk_'.str_repeat('c', 48), 'test', includeErrorMessage: true),
            $transport,
        );
        self::assertSame(CaptureOutcome::Accepted, $optInClient->captureMessage($raw)->outcome);
        self::assertSame(1, $sent);
        $event = json_decode(explode("\n", $lastBody)[2], true, flags: JSON_THROW_ON_ERROR);
        $scrubbed = $event['message'];
        foreach (['alice@example.test', 'eyJhbGciOiJIUzI1NiJ9', 'site_pk_', 'supersecret', '123456789012'] as $forbidden) {
            self::assertStringNotContainsString($forbidden, $scrubbed);
        }
        foreach (['[email]', '[redacted]', '[number]'] as $marker) {
            self::assertStringContainsString($marker, $scrubbed);
        }
    }

    public function test_in_flight_concurrency_limit_caps_at_four_and_recovers(): void
    {
        $state = new class () {
            public int $depth = 0;
            public int $maxDepth = 0;
            public ?CaptureOutcome $fifthOutcome = null;
            /** @var list<CaptureOutcome> */
            public array $nestedOutcomes = [];
        };
        /** @var Client|null $client */
        $client = null;
        $client = new Client(
            new Config('https://errors.example.test', 'site_pk_'.str_repeat('n', 48), 'test'),
            function (DeliveryRequest $request) use (&$client, $state): int {
                self::assertInstanceOf(Client::class, $client);
                $state->depth++;
                $state->maxDepth = max($state->maxDepth, $state->depth);
                if ($state->depth < 4) {
                    $state->nestedOutcomes[] = $client->captureException(new CaptureRequest(new \RuntimeException('nested-'.$state->depth)))->outcome;
                } elseif ($state->depth === 4) {
                    $state->fifthOutcome = $client->captureException(new CaptureRequest(new \RuntimeException('fifth')))->outcome;
                }
                $state->depth--;

                return 202;
            },
        );

        self::assertSame(CaptureOutcome::Accepted, $client->captureException(new CaptureRequest(new \RuntimeException('first')))->outcome);
        self::assertSame(4, $state->maxDepth);
        self::assertSame([CaptureOutcome::Accepted, CaptureOutcome::Accepted, CaptureOutcome::Accepted], $state->nestedOutcomes);
        self::assertSame(CaptureOutcome::Limited, $state->fifthOutcome);
        self::assertSame(CaptureOutcome::Accepted, $client->captureException(new CaptureRequest(new \RuntimeException('after-recovery')))->outcome);
    }
}
