<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Admin\SiteDomain\DNSExpectation;
use HaakCo\Custd\Admin\SiteDomain\ExtendSiteDomainMoveRequest;
use HaakCo\Custd\Admin\SiteDomain\SiteDNSCheck;
use HaakCo\Custd\Admin\SiteDomain\SiteDNSMatch;
use HaakCo\Custd\Admin\SiteDomain\SiteDNSPurpose;
use HaakCo\Custd\Admin\SiteDomain\SiteDNSRecordKind;
use HaakCo\Custd\Admin\SiteDomain\SiteDNSRecordType;
use HaakCo\Custd\Admin\SiteDomain\SiteDomainMoveDirection;
use HaakCo\Custd\Admin\SiteDomain\SiteDomainMoveState;
use HaakCo\Custd\Admin\SiteDomain\SiteRegistration;
use HaakCo\Custd\Admin\SiteDomain\SiteRule;
use HaakCo\Custd\Admin\SiteDomain\StartSiteDomainMoveRequest;
use HaakCo\Custd\CustdClient;
use PHPUnit\Framework\TestCase;

final class SiteDomainMovesAndRegistrationHistoryTest extends TestCase
{
    public function testRegistrationHistoryAndDNSHealthDecode(): void
    {
        $calls = [];
        $transport = function (string $method, string $url, ?array $body) use (&$calls): array {
            $calls[] = $method . ' ' . parse_url($url, PHP_URL_PATH);
            $path = (string) parse_url($url, PHP_URL_PATH);
            $payload = str_ends_with($path, '/registration-history')
                ? [
                    'periods' => [[
                        'domain' => 'example.com',
                        'source' => 'https://rdap.example',
                        'registrar' => 'Example Registrar',
                        'statuses' => ['clientHold'],
                        'nameservers' => ['ns1.example.com'],
                        'fromStart' => true,
                        'startedAt' => '2026-12-20T08:00:00Z',
                        'confirmedAt' => '2026-12-21T08:00:00Z',
                    ]],
                ]
                : [
                    'domainUuid' => 'd-1',
                    'state' => 'completed',
                    'snapshot' => [
                        'checkedAt' => '2026-12-21T08:00:00Z',
                        'lookups' => [],
                        'health' => [
                            'distinctNetworks' => 2,
                            'dsMatchesDnskey' => true,
                            'dnssecAlgorithms' => 'DQ==',
                            'caaIssuers' => ['letsencrypt.org'],
                        ],
                    ],
                ];

            return ['status' => 200, 'body' => json_encode($payload, JSON_THROW_ON_ERROR)];
        };

        $client = new CustdClient('http://localhost:8080', 'token', ['admin_http_client' => $transport]);
        $history = $client->adminSiteDomains()->getRegistrationHistory('d-1');
        self::assertCount(1, $history->periods);
        self::assertSame('Example Registrar', $history->periods[0]->registrar);

        $check = $client->adminSiteDomains()->getDNSCheck('d-1');
        self::assertInstanceOf(SiteDNSCheck::class, $check);
        self::assertNotNull($check->snapshot);
        self::assertNotNull($check->snapshot->health);
        self::assertSame(2, $check->snapshot->health->distinctNetworks);
        self::assertSame('DQ==', $check->snapshot->health->dnssecAlgorithms);
        self::assertSame('safety', SiteDNSPurpose::SAFETY);
        self::assertSame('CAA', SiteDNSRecordType::CAA);
        self::assertSame('DNSKEY', SiteDNSRecordKind::DNSKEY);
        self::assertSame('registration.hold', SiteRule::REGISTRATION_HOLD);
        self::assertSame('cors.wildcard-with-credentials', SiteRule::CORS_WILDCARD_WITH_CREDENTIALS);

        $reg = SiteRegistration::fromPayload((object) [
            'domain' => 'example.com',
            'readAt' => '2026-12-21T08:00:00Z',
            'registrar' => 'Example Registrar',
            'statuses' => ['ok'],
            'nameservers' => ['ns1.example.com'],
        ]);
        self::assertSame('Example Registrar', $reg->registrar);
    }

    public function testDomainMovesLifecycle(): void
    {
        $calls = [];
        $move = [
            'uuid' => 'm-1',
            'domainUuid' => 'd-1',
            'direction' => SiteDomainMoveDirection::MOVE_IN,
            'state' => SiteDomainMoveState::ACTIVE,
            'expectedRecords' => [[
                'host' => 'example.com',
                'recordType' => SiteDNSRecordType::A,
                'match' => SiteDNSMatch::EXACT,
                'values' => ['203.0.113.1'],
            ]],
            'steps' => [],
            'warnings' => [],
            'consecutiveMatches' => 0,
            'requiredMatches' => 3,
            'startedAt' => '2026-12-21T08:00:00Z',
            'expiresAt' => '2026-12-24T08:00:00Z',
        ];
        $transport = function (string $method, string $url, ?array $body) use (&$calls, $move): array {
            $path = (string) parse_url($url, PHP_URL_PATH);
            $calls[] = $method . ' ' . $path;
            $payload = ($method === 'GET' && str_ends_with($path, '/moves')) ? ['moves' => [$move]] : $move;

            return ['status' => 200, 'body' => json_encode($payload, JSON_THROW_ON_ERROR)];
        };

        $domains = (new CustdClient('http://localhost:8080', 'token', ['admin_http_client' => $transport]))->adminSiteDomains();
        self::assertCount(1, $domains->listDomainMoves('d-1')->moves);
        $started = $domains->startDomainMove('d-1', new StartSiteDomainMoveRequest(
            SiteDomainMoveDirection::MOVE_IN,
            [new DNSExpectation('example.com', SiteDNSRecordType::A, SiteDNSMatch::EXACT, ['203.0.113.1'])],
            72,
        ));
        self::assertSame('m-1', $started->uuid);
        self::assertSame('active', $domains->getDomainMove('d-1', 'm-1')->state);
        self::assertSame('m-1', $domains->extendDomainMove('d-1', 'm-1', new ExtendSiteDomainMoveRequest(24))->uuid);
        self::assertSame('m-1', $domains->cancelDomainMove('d-1', 'm-1')->uuid);
        self::assertSame([
            'GET /api/v1/site-domains/d-1/moves',
            'POST /api/v1/site-domains/d-1/moves',
            'GET /api/v1/site-domains/d-1/moves/m-1',
            'POST /api/v1/site-domains/d-1/moves/m-1/extend',
            'POST /api/v1/site-domains/d-1/moves/m-1/cancel',
        ], $calls);
    }
}
