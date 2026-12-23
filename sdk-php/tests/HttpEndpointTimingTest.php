<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\CustdClient;
use HaakCo\Custd\HttpEndpointTiming;
use HaakCo\Custd\HttpEndpointTimingMiddleware;
use PHPUnit\Framework\TestCase;

final class HttpEndpointTimingTest extends TestCase
{
    public function testContractFixture(): void
    {
        $raw = file_get_contents(__DIR__ . '/../../contract-fixtures/http-endpoint-timing.json');
        self::assertIsString($raw);
        /** @var array<string, mixed> $fixture */
        $fixture = json_decode($raw, true, flags: JSON_THROW_ON_ERROR);

        foreach (['valid', 'minimal'] as $key) {
            /** @var array<string, mixed> $case */
            $case = $fixture[$key];
            /** @var array<string, mixed> $input */
            $input = $case['input'];
            $event = HttpEndpointTiming::createEvent($input);
            self::assertSame($fixture['eventTypeSlug'], $event['eventTypeSlug']);
            self::assertSame($fixture['schemaVersion'], $event['schemaVersion']);
            self::assertSame(['device' => ['type' => 'server']], $event['context']);
            self::assertSame($case['expectedPayload'], $event['payload']);
            self::assertSame(array_key_exists('companySlug', $input), array_key_exists('companySlug', $event));
        }

        /** @var list<array{raw: string, expected: string}> $routeCases */
        $routeCases = $fixture['routeNormalization'];
        foreach ($routeCases as $row) {
            self::assertSame($row['expected'], HttpEndpointTiming::sanitizeRoute($row['raw']));
        }

        self::assertSame(
            HttpEndpointTiming::MAX_ROUTE_LENGTH,
            strlen(HttpEndpointTiming::sanitizeRoute('/' . str_repeat('a', 300))),
        );

        /** @var list<array{statusCode: int, expected: string}> $statusCases */
        $statusCases = $fixture['statusClasses'];
        foreach ($statusCases as $row) {
            self::assertSame($row['expected'], HttpEndpointTiming::statusClassFromCode($row['statusCode']));
        }

        /** @var list<array{name: string, input: array<string, mixed>}> $rejected */
        $rejected = $fixture['rejected'];
        foreach ($rejected as $row) {
            try {
                HttpEndpointTiming::createEvent($row['input']);
                self::fail("expected rejection for {$row['name']}");
            } catch (\InvalidArgumentException) {
                self::addToAssertionCount(1);
            }
        }
    }

    public function testMiddlewareSupportsLaravelAndPsr15AndFailsOpen(): void
    {
        $sent = [];
        $client = new CustdClient('http://localhost:8080', 'test-token', [
            'environment' => 'production',
            'http_client' => static function (string $url, array $payload) use (&$sent): array {
                $sent[] = ['url' => $url, 'payload' => $payload];

                return ['status' => 202, 'body' => '{"success":true}'];
            },
        ]);

        $middleware = new HttpEndpointTimingMiddleware(
            $client,
            'acme',
            'orders-api',
            dbMetricsResolver: static fn (): array => ['dbQueries' => 4, 'dbDurationMs' => 27, 'slowestQueryMs' => 11],
        );

        $laravelRequest = new class () {
            public function method(): string
            {
                return 'post';
            }

            public function route(): object
            {
                return new class () {
                    public function uri(): string
                    {
                        return '/api/v1/orders/{id}';
                    }
                };
            }
        };

        $laravelResponse = new class () {
            public function status(): int
            {
                return 201;
            }
        };

        $result = $middleware->handle($laravelRequest, static fn (): object => $laravelResponse);
        self::assertSame($laravelResponse, $result);

        $psrRequest = new class () {
            public function getMethod(): string
            {
                return 'GET';
            }
        };
        $psrHandler = new class () {
            public function handle(mixed $request): object
            {
                return new class () {
                    public function getStatusCode(): int
                    {
                        return 404;
                    }
                };
            }
        };
        $psrMiddleware = new HttpEndpointTimingMiddleware(
            $client,
            'acme',
            'orders-api',
            routeResolver: static fn (): string => '/api/v1/orders/{id}?secret=1',
        );
        $psrMiddleware->process($psrRequest, $psrHandler);

        // Missing route template fails open without emitting.
        $unmatchedMiddleware = new HttpEndpointTimingMiddleware($client, 'acme', 'orders-api');
        $unmatchedMiddleware->handle(new class () {
            public function method(): string
            {
                return 'GET';
            }
        }, static fn (): object => $laravelResponse);

        self::assertCount(2, $sent);
        self::assertSame('http-endpoint-timing', $sent[0]['payload']['eventTypeSlug']);
        self::assertSame('production', $sent[0]['payload']['labels']['custd.environment']);
        self::assertSame('POST', $sent[0]['payload']['payload']['method']);
        self::assertSame('2xx', $sent[0]['payload']['payload']['statusClass']);
        self::assertSame(4, $sent[0]['payload']['payload']['dbQueries']);
        self::assertSame('/api/v1/orders/{id}', $sent[1]['payload']['payload']['route']);
        self::assertSame('4xx', $sent[1]['payload']['payload']['statusClass']);
    }
}
