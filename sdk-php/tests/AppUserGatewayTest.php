<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\App\AppUserGateway;
use HaakCo\Custd\App\AppUserGatewayImports;
use HaakCo\Custd\App\AppUserGatewayRequest;
use HaakCo\Custd\App\AppUserImportedRow;
use HaakCo\Custd\App\AppUserImportField;
use HaakCo\Custd\Auth\ApplicationPrincipal;
use HaakCo\Custd\CustdClient;
use HaakCo\Custd\CustdSignature;
use HaakCo\Custd\Testing\FakeCustd;
use HaakCo\Custd\Testing\FakeCustdConfig;
use HaakCo\Custd\Testing\FakeTokenOptions;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/** The app-user gateway and signature check against the contract every SDK shares. */
final class AppUserGatewayTest extends TestCase
{
    private const OTHER_ENVIRONMENT = '01a104c3-fd1a-7f2e-9c54-5d3b4a1c9f10';

    /** @return array<string, mixed> */
    private static function fixture(string $name): array
    {
        $json = (string) file_get_contents(__DIR__ . "/../../contract-fixtures/{$name}.json");
        $fixture = json_decode($json, true, flags: JSON_THROW_ON_ERROR);
        // Upstream answers keep their objects: as arrays an empty {} would be sent as [].
        foreach (json_decode($json, flags: JSON_THROW_ON_ERROR)->cases as $index => $case) {
            foreach ($case->upstream ?? [] as $call => $answer) {
                $fixture['cases'][$index]['upstream'][$call]['response'] = json_encode($answer->response ?? null);
            }
        }

        return $fixture;
    }

    /** @return iterable<string, array{array<string, mixed>}> */
    public static function gatewayCases(): iterable
    {
        foreach (self::fixture('app-user-gateway')['cases'] as $case) {
            yield $case['name'] => [$case];
        }
    }

    /** @param array<string, mixed> $case */
    #[DataProvider('gatewayCases')]
    public function testContract(array $case): void
    {
        $fixture = self::fixture('app-user-gateway');
        $fake = new FakeCustd(new FakeCustdConfig(environmentId: $fixture['environmentId']));
        $upstream = $case['upstream'];
        $rows = [];
        $undone = [];
        $imports = new AppUserGatewayImports(
            fields: array_map(static fn (array $field) => new AppUserImportField(...$field), $fixture['importFields']),
            permissions: $case['importPermissions'] ?? [],
            onCommitted: function (ApplicationPrincipal $who, string $id, array $batch) use ($fixture, $case, &$rows): void {
                self::assertSame([$fixture['organisationId'], $fixture['importId']], [$who->organisationId, $id]);
                if ($case['appFails'] ?? false) {
                    throw new \RuntimeException('database password is hunter2');
                }
                array_push($rows, ...array_map(static fn (AppUserImportedRow $row) => get_object_vars($row), $batch));
            },
            onUndone: function (ApplicationPrincipal $who, string $id) use (&$undone): void {
                $undone[] = $id;
            },
        );
        $request = $case['request'];
        $body = isset($request['bodyBytes']) ? str_repeat('x', $request['bodyBytes']) : '';
        if (array_key_exists('body', $request)) {
            $body = json_encode($request['body'], JSON_THROW_ON_ERROR);
        }

        $answer = (new AppUserGateway($this->client($fake, $upstream)->app(), $imports))->handle(new AppUserGatewayRequest(
            $request['method'],
            $request['path'],
            $request['query'] ?? [],
            $body,
            self::token($fake, $fixture, $case),
        ));

        self::assertSame($case['response']['status'], $answer->status, $answer->body);
        self::assertSame('no-store', $answer->headers['Cache-Control']);
        self::assertEquals(
            self::withoutNulls($case['response']['body'] ?? null),
            self::withoutNulls(json_decode($answer->body, true)),
        );
        self::assertSame([], $upstream);
        self::assertEquals($case['appRows'] ?? [], $rows);
        self::assertSame(($case['appUndone'] ?? false) ? [$fixture['importId']] : [], $undone);
    }

    /** @param list<array<string, mixed>> $upstream */
    private function client(FakeCustd $fake, array &$upstream): CustdClient
    {
        $options = $fake->clientOptions();
        $options['admin_http_client'] = function (
            string $method,
            string $url,
            array|string|null $body,
            string $token,
        ) use (&$upstream): array {
            $want = array_shift($upstream);
            self::assertNotNull($want, "unexpected upstream call {$method} {$url}");
            parse_str((string) parse_url($url, PHP_URL_QUERY), $query);
            self::assertEquals(
                [$want['method'], $want['path'], $want['query'] ?? []],
                [$method, parse_url($url, PHP_URL_PATH), $query],
            );
            if (array_key_exists('body', $want)) {
                $sent = is_string($body) ? $body : json_encode($body, JSON_THROW_ON_ERROR);
                self::assertEquals($want['body'], json_decode($sent, true));
            }
            self::assertStringStartsWith('fake-', $token);

            return [
                'status' => $want['status'],
                'body' => $want['response'] === 'null' ? '' : $want['response'],
                'headers' => ['content-type' => 'application/json'],
            ];
        };

        return CustdClient::fromEnvironment($fake->environment(), $options);
    }

    /**
     * @param array<string, mixed> $fixture
     * @param array<string, mixed> $case
     */
    private static function token(FakeCustd $fake, array $fixture, array $case): string
    {
        $kind = $case['request']['token'] ?? null;
        if ($kind === 'none') {
            return '';
        }
        $token = $fake->mintToken(new FakeTokenOptions(
            subject: $fixture['subject'],
            organisationId: $fixture['organisationId'],
            role: $case['role'],
            permissions: $case['permissions'] ?? [],
            environmentId: $kind === 'otherEnvironment' ? self::OTHER_ENVIRONMENT : null,
        ));

        return $kind === 'forged' ? substr($token, 0, -8) . 'AAAAAAAA' : $token;
    }

    /** Null and absent are the same answer. */
    private static function withoutNulls(mixed $value): mixed
    {
        if (!is_array($value)) {
            return $value;
        }

        return array_map(self::withoutNulls(...), array_filter($value, static fn (mixed $item): bool => $item !== null));
    }

    public function testEmptyMapsStayJsonObjects(): void
    {
        $fake = new FakeCustd();
        $gateway = new AppUserGateway($fake->client()->app());
        $answer = $gateway->handle(new AppUserGatewayRequest(
            'GET',
            '/notifications/preferences',
            bearerToken: $fake->mintToken(),
        ));

        self::assertSame(200, $answer->status);
        self::assertStringNotContainsString('"channelPrefs":[]', $answer->body);
    }

    public function testFakeCustdRefusesAppUserTokensLikeCustd(): void
    {
        $fake = new FakeCustd();
        foreach (self::fixture('app-user-gateway')['serverCredentialRoutes'] as $prefix) {
            $answer = $fake->handleRequest('GET', "https://api.custd.test{$prefix}environments/x/plans", null, $fake->mintToken());
            self::assertSame(401, $answer['status'], $prefix);
        }
    }

    public function testSignatureContract(): void
    {
        foreach (self::fixture('custd-signature')['cases'] as $case) {
            self::assertSame($case['valid'], CustdSignature::verify(
                $case['secret'],
                $case['header'],
                (string) base64_decode($case['bodyBase64'], true),
                $case['toleranceSeconds'] ?? CustdSignature::DEFAULT_TOLERANCE_SECONDS,
                $case['nowUnix'],
            ), $case['name']);
        }
        self::assertFalse(CustdSignature::verify('secret', null, ''));
    }
}
