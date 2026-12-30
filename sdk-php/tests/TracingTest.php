<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Tracing\Client;
use HaakCo\Custd\Tracing\Config;
use HaakCo\Custd\Tracing\Delivery;
use HaakCo\Custd\Tracing\HealthPath;
use HaakCo\Custd\Tracing\Outcome;
use HaakCo\Custd\Tracing\SqlText;
use HaakCo\Custd\Tracing\TraceIds;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class TracingTest extends TestCase
{
    private const START_NS = 1_798_621_200_000_000_000;

    private int $nowNs = self::START_NS;

    private float $random = 0.0;

    /** @param array{name: string, system: string, sql: string, expected: string} $case */
    #[DataProvider('sqlCases')]
    public function test_query_text_has_no_values(array $case): void
    {
        self::assertSame($case['expected'], SqlText::withoutValues($case['system'], $case['sql']));
    }

    /** @return iterable<string, array{array<string, mixed>}> */
    public static function sqlCases(): iterable
    {
        return self::cases('sql');
    }

    public function test_settings(): void
    {
        $fixture = self::fixture('settings');
        foreach ($fixture['sample'] as $case) {
            self::assertEqualsWithDelta($case['expected'], Config::sampleFrom($case['value']), 1e-9, json_encode($case, JSON_THROW_ON_ERROR));
        }
        foreach ($fixture['slowMs'] as $case) {
            self::assertSame($case['expected'], Config::slowMsFrom($case['value']), json_encode($case, JSON_THROW_ON_ERROR));
        }
        foreach ($fixture['keys'] as $case) {
            try {
                $config = Config::fromEnv('api', env: ['CUSTD_TRACE_KEY' => $case['value']]);
            } catch (\InvalidArgumentException) {
                $config = null;
            }
            self::assertSame($case['valid'], $config !== null, json_encode($case, JSON_THROW_ON_ERROR));
        }
    }

    public function test_the_environment_gives_every_setting(): void
    {
        $config = Config::fromEnv('api', 'staging', 'not a release', 'not a commit', [
            'CUSTD_TRACE_KEY' => self::key(), 'CUSTD_TRACE_SAMPLE' => '0.5', 'CUSTD_TRACE_SLOW_MS' => '250', 'CUSTD_API_URL' => 'http://localhost:8120',
        ]);

        self::assertNotNull($config);
        self::assertSame(['http://localhost:8120/v1/traces', 0.5, 250, null, null], [$config->url, $config->sample, $config->slowMs, $config->release, $config->commit]);
        self::assertSame('https://custd.com/v1/traces', Config::fromEnv('api', env: ['CUSTD_TRACE_KEY' => self::key()])?->url);
    }

    public function test_the_key_is_never_sent_in_plain_text(): void
    {
        $this->expectException(\InvalidArgumentException::class);
        new Config(self::key(), 'api', 'http://custd.example.test');
    }

    /** @param array<string, mixed> $case */
    #[DataProvider('decisionCases')]
    public function test_which_traces_are_sent(array $case): void
    {
        $client = $this->client($case['sample'], $case['slowMs']);
        $this->random = $case['random'];
        $trace = $client->start();
        $client->recordQuery($trace, 'sqlite', 'select 1', 1);
        $this->nowNs += $case['durationMs'] * 1_000_000;
        $delivery = $client->finish($trace, Outcome::request('GET', '/', $case['statusCode']));

        self::assertSame($case['expected']['sent'], $delivery !== null);
        foreach (self::spans($delivery) as $span) {
            self::assertSame($case['expected']['kept'], self::attribute($span, 'custd.trace.kept'));
        }
    }

    /** @return iterable<string, array{array<string, mixed>}> */
    public static function decisionCases(): iterable
    {
        return self::cases('decisions');
    }

    public function test_one_process_keeps_a_bounded_number_of_traces_a_minute(): void
    {
        $client = $this->client();
        foreach (self::fixture('decisions')['keptPerMinute']['steps'] as $step) {
            $this->nowNs = self::START_NS + $step['atMs'] * 1_000_000;
            $this->random = $step['random'];
            $sent = 0;
            for ($i = 0; $i < $step['count']; $i++) {
                $trace = $client->start();
                $mayBeSent = $client->idsFor($trace) !== null;
                $isSent = $client->finish($trace, Outcome::request('GET', '/', 500)) !== null;
                self::assertSame($mayBeSent, $isSent, 'an error gets the ids of a trace only when that trace can be sent');
                $sent += (int) $isSent;
            }
            self::assertSame($step['expectedSent'], $sent, json_encode($step, JSON_THROW_ON_ERROR));
        }
    }

    public function test_the_longest_queries_stay(): void
    {
        $fixture = self::fixture('span-limit');
        $client = $this->client();
        $trace = $client->start();
        foreach ($fixture['queryDurationsMs'] as $index => $durationMs) {
            // The place of a query is in its name, which stays in the text.
            $client->recordQuery($trace, 'sqlite', "select q$index", $durationMs);
        }
        $spans = self::spans($client->finish($trace, Outcome::request('GET', '/', 200)));

        self::assertCount($fixture['maxSpans'], $spans);
        self::assertSame((string) $fixture['expected']['queryCount'], self::attribute($spans[0], 'db.query.count'));
        self::assertEquals($fixture['expected']['queryDurationMs'], self::attribute($spans[0], 'db.duration_ms'));
        self::assertSame(
            array_map(static fn (int $index): string => "select q$index", $fixture['expected']['keptQueryIndexes']),
            array_map(static fn (array $span): mixed => self::attribute($span, 'db.query.text'), array_slice($spans, 1)),
        );
    }

    public function test_health_checks_are_known_by_their_path(): void
    {
        $fixture = self::fixture('health-paths');
        self::assertSame($fixture['skipped'], array_values(array_filter($fixture['skipped'], HealthPath::matches(...))));
        self::assertSame([], array_values(array_filter($fixture['traced'], HealthPath::matches(...))));
    }

    /** @param array{name: string, header: ?string, expected: ?array{traceId: string, parentSpanId: string}} $case */
    #[DataProvider('parentCases')]
    public function test_the_callers_trace_goes_on(array $case): void
    {
        $caller = TraceIds::fromTraceparent($case['header']);

        self::assertSame($case['expected'], $caller === null ? null : ['traceId' => $caller->traceId, 'parentSpanId' => $caller->spanId]);
    }

    /** @return iterable<string, array{array<string, mixed>}> */
    public static function parentCases(): iterable
    {
        return self::cases('parent');
    }

    /** @param array<string, mixed> $case */
    #[DataProvider('requestCases')]
    public function test_the_whole_request(array $case): void
    {
        $ids = $case['newIds'];
        $settings = $case['config'];
        $client = new Client(new Config(
            $settings['key'],
            $settings['serviceName'],
            $settings['baseUrl'],
            $settings['environment'],
            $settings['release'],
            $settings['commit'],
            $settings['sample'],
            $settings['slowMs'],
            fn (): int => $this->nowNs,
            static fn (): float => $case['random'],
            static function (int $bytes) use (&$ids): string {
                $id = array_shift($ids);
                self::assertSame($bytes * 2, strlen($id));

                return $id;
            },
        ));
        $this->nowNs = (int) $case['startTimeUnixNano'];
        $trace = $client->start($case['traceparent']);
        foreach ($case['queries'] as $query) {
            $this->nowNs = (int) $query['endTimeUnixNano'];
            $client->recordQuery($trace, $query['system'], $query['sql'], ($this->nowNs - (int) $query['startTimeUnixNano']) / 1_000_000);
        }
        $this->nowNs = (int) $case['endTimeUnixNano'];
        $delivery = $client->finish($trace, isset($case['job'])
            ? Outcome::job($case['job']['name'], $case['job']['failed'], $case['job']['errorType'])
            : Outcome::request($case['request']['method'], $case['request']['route'], $case['request']['statusCode'], $case['request']['errorType']));

        self::assertNotNull($delivery);
        self::assertSame([], $ids);
        self::assertSame([$case['expected']['url'], $case['expected']['headers']], [$delivery->url, $delivery->headers]);
        self::assertEquals($case['expected']['body'], json_decode($delivery->body, true, flags: JSON_THROW_ON_ERROR));
        foreach ($case['mustNotContain'] as $text) {
            self::assertStringNotContainsString($text, $delivery->body);
        }
    }

    /** @return iterable<string, array{array<string, mixed>}> */
    public static function requestCases(): iterable
    {
        return self::cases('request');
    }

    public function test_an_anonymous_exception_does_not_name_its_file(): void
    {
        self::assertSame('RuntimeException@anonymous', Outcome::errorTypeOf(new class () extends \RuntimeException {
        }));
    }

    public function test_a_clock_that_is_set_back_and_broken_text_still_give_a_valid_request(): void
    {
        $client = $this->client(1);
        $trace = $client->start();
        $client->recordQuery($trace, 'sqlite', "select \xC3\x28", 1);
        $this->nowNs -= 5_000_000_000;
        $spans = self::spans($client->finish($trace, Outcome::request('GET', '/', 200)));

        self::assertSame($spans[0]['startTimeUnixNano'], $spans[0]['endTimeUnixNano']);
        self::assertSame("select \u{FFFD}(", self::attribute($spans[1], 'db.query.text'));
    }

    public function test_a_failed_delivery_is_dropped(): void
    {
        $attempts = 0;
        $delivery = new Delivery('https://custd.example.test/v1/traces', [], '{}');
        $config = new Config(self::key(), 'api');
        $broken = new Client($config, static function () use (&$attempts): int {
            $attempts++;
            throw new \RuntimeException('no network');
        });

        self::assertFalse($broken->send($delivery));
        self::assertSame(1, $attempts);
        self::assertFalse((new Client($config, static fn (): int => 401))->send($delivery));
        self::assertTrue((new Client($config, static fn (): int => 202))->send($delivery));
    }

    private function client(float $sample = 0.01, int $slowMs = 500): Client
    {
        return new Client(new Config(self::key(), 'api', sample: $sample, slowMs: $slowMs, clock: fn (): int => $this->nowNs, random: fn (): float => $this->random));
    }

    private static function key(): string
    {
        return 'site_tk_'.str_repeat('a', 48);
    }

    /** @return list<array<string, mixed>> */
    private static function spans(?Delivery $delivery): array
    {
        return $delivery === null ? [] : json_decode($delivery->body, true, flags: JSON_THROW_ON_ERROR)['resourceSpans'][0]['scopeSpans'][0]['spans'];
    }

    /** @param array<string, mixed> $span */
    private static function attribute(array $span, string $key): mixed
    {
        foreach ($span['attributes'] as $attribute) {
            if ($attribute['key'] === $key) {
                return array_values($attribute['value'])[0];
            }
        }

        return null;
    }

    /** @return iterable<string, array{array<string, mixed>}> */
    private static function cases(string $name): iterable
    {
        foreach (self::fixture($name)['cases'] as $case) {
            yield $case['name'] => [$case];
        }
    }

    /** @return array<string, mixed> */
    private static function fixture(string $name): array
    {
        $json = file_get_contents(dirname(__DIR__, 2)."/contract-fixtures/trace-$name.json");
        self::assertIsString($json);

        return json_decode($json, true, flags: JSON_THROW_ON_ERROR);
    }
}
