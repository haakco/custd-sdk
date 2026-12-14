<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Admin\AdminProblemException;
use HaakCo\Custd\Admin\ProtectedDomain\ProtectedDomainAddRequest;
use HaakCo\Custd\Admin\ProtectedDomain\ProtectedDomainExceptionListQuery;
use HaakCo\Custd\Admin\ProtectedDomain\ProtectedDomainExceptionRequest;
use HaakCo\Custd\Admin\ProtectedDomain\ProtectedDomainListQuery;
use HaakCo\Custd\Admin\ProtectedDomain\ProtectedDomainProblemCode;
use HaakCo\Custd\Admin\ProtectedDomain\ProtectedDomainSource;
use HaakCo\Custd\Admin\ProtectedDomain\ProtectedDomainSurface;
use HaakCo\Custd\Admin\ProtectedDomain\ProtectedDomainSyncAddRequest;
use HaakCo\Custd\Admin\ProtectedDomain\ProtectedDomainSyncRemoveRequest;
use HaakCo\Custd\CustdClient;
use PHPUnit\Framework\TestCase;

/** Replays contract-fixtures/protected-domains.json through the sync and operator calls. */
final class ProtectedDomainClientTest extends TestCase
{
    private const BASE = 'http://localhost:8080';

    /** @var list<array{route: string, body: mixed, headers: array<string, string>}> */
    private array $calls = [];

    public function testExportKeepsTheEtagAndAnUnchangedListIsNull(): void
    {
        $etag = self::fixture('etag');
        self::assertIsString($etag);

        $export = $this->client(200, self::fixture('export'), ['ETag' => $etag])->protectedDomainSync()->exportProtectedDomains();
        $unchanged = $this->client(304, null, ['ETag' => $etag])->protectedDomainSync()->exportProtectedDomains($etag);

        self::assertNotNull($export);
        self::assertSame($etag, $export->etag);
        $rows = implode('', array_map(static fn ($row): string => "{$row->name}\t{$row->source}\n", $export->names));
        self::assertSame('"' . hash('sha256', $rows) . '"', $export->etag);
        self::assertNull($unchanged);
        self::assertSame('GET ' . self::BASE . '/api/v1/protected-domains/export', $this->calls[0]['route']);
        self::assertArrayNotHasKey('If-None-Match', $this->calls[0]['headers']);
        self::assertSame($etag, $this->calls[1]['headers']['If-None-Match']);
    }

    public function testExportRefusalIsNeverAnUnchangedList(): void
    {
        $this->expectException(AdminProblemException::class);

        $this->client(403, ['type' => 'about:blank', 'title' => 'Forbidden', 'status' => 403, 'code' => 'forbidden'])
            ->protectedDomainSync()->exportProtectedDomains('"old"');
    }

    public function testSyncAddsAndRemovesWithTheStaffReference(): void
    {
        $added = $this->client(201, self::fixture('domain'))->protectedDomainSync()->addProtectedDomain(
            new ProtectedDomainSyncAddRequest(name: 'absa.co.za', reason: 'Bank', staffReference: 'staff-1'),
        );
        $this->client(204, null)->protectedDomainSync()->removeProtectedDomain(
            'absa.co.za',
            new ProtectedDomainSyncRemoveRequest(reason: 'Mistake', staffReference: 'staff-1'),
        );

        self::assertSame('absa.co.za', $added->name);
        self::assertSame(ProtectedDomainSource::OPERATOR, $added->source);
        self::assertSame([
            'POST ' . self::BASE . '/api/v1/protected-domains',
            'DELETE ' . self::BASE . '/api/v1/protected-domains/absa.co.za',
        ], array_column($this->calls, 'route'));
        self::assertSame([
            ['name' => 'absa.co.za', 'reason' => 'Bank', 'staffReference' => 'staff-1'],
            ['reason' => 'Mistake', 'staffReference' => 'staff-1'],
        ], array_column($this->calls, 'body'));
    }

    public function testRemovingARankingNameCarriesItsCode(): void
    {
        try {
            $this->client(409, self::fixture('rankingProblem'))->protectedDomainSync()->removeProtectedDomain(
                'google.com',
                new ProtectedDomainSyncRemoveRequest(reason: 'Mistake', staffReference: 'staff-1'),
            );
            self::fail('expected a refusal');
        } catch (AdminProblemException $refusal) {
            self::assertSame(409, $refusal->status);
            self::assertSame(ProtectedDomainProblemCode::RANKING, $refusal->problem->code);
        }
    }

    public function testOperatorManagesNamesAndExceptions(): void
    {
        $page = $this->client(200, self::fixture('list'))->adminProtectedDomains()
            ->list(new ProtectedDomainListQuery(search: 'a b', source: ProtectedDomainSource::RANKING, limit: 50, offset: 100));
        $this->client(201, self::fixture('domain'))->adminProtectedDomains()->add(new ProtectedDomainAddRequest('absa.co.za', 'Bank'));
        $this->client(204, null)->adminProtectedDomains()->remove('d/1', 'Mistake');
        $held = $this->client(200, self::fixture('held'))->adminProtectedDomains()->listHeldNames();
        $exceptions = $this->client(200, self::fixture('exceptionList'))->adminProtectedDomains()
            ->listExceptions(new ProtectedDomainExceptionListQuery(search: 'acme'));
        $allowed = $this->client(201, self::fixture('exception'))->adminProtectedDomains()
            ->allowException(new ProtectedDomainExceptionRequest('acme', 'absa.co.za', 'Our client'));
        $this->client(204, null)->adminProtectedDomains()->withdrawException('e-1', 'Left');

        self::assertSame(9001, $page->total);
        self::assertSame('', $page->protectedDomains[1]->reason);
        self::assertSame(ProtectedDomainSurface::SIGN_IN, $held->heldNames[0]->surface);
        self::assertSame('absa.co.za', $held->heldNames[0]->protectedBy);
        self::assertSame('Acme Inc', $exceptions->exceptions[0]->companyName);
        self::assertSame('acme', $allowed->companySlug);
        $domains = self::BASE . '/api/v1/admin/protected-domains';
        $exceptionsPath = self::BASE . '/api/v1/admin/protected-domain-exceptions';
        self::assertSame([
            "GET {$domains}?search=a%20b&source=ranking&limit=50&offset=100",
            "POST {$domains}",
            "DELETE {$domains}/d%2F1",
            "GET {$domains}/held",
            "GET {$exceptionsPath}?search=acme",
            "POST {$exceptionsPath}",
            "DELETE {$exceptionsPath}/e-1",
        ], array_column($this->calls, 'route'));
        self::assertSame([
            null,
            ['name' => 'absa.co.za', 'reason' => 'Bank'],
            ['reason' => 'Mistake'],
            null,
            null,
            ['companySlug' => 'acme', 'name' => 'absa.co.za', 'reason' => 'Our client'],
            ['reason' => 'Left'],
        ], array_column($this->calls, 'body'));
    }

    /** @param array<string, string> $headers */
    private function client(int $status, mixed $body, array $headers = []): CustdClient
    {
        $transport = function (string $method, string $url, mixed $sent, string $token, array $sentHeaders = []) use ($status, $body, $headers): array {
            $this->calls[] = ['route' => "{$method} {$url}", 'body' => $sent, 'headers' => $sentHeaders];

            return ['status' => $status, 'body' => $body === null ? '' : json_encode($body, JSON_THROW_ON_ERROR), 'headers' => $headers];
        };

        return new CustdClient(self::BASE, 'token', ['admin_http_client' => $transport]);
    }

    private static function fixture(string $key): mixed
    {
        $contents = file_get_contents(__DIR__ . '/../../contract-fixtures/protected-domains.json');
        self::assertIsString($contents);

        return json_decode($contents, true, flags: JSON_THROW_ON_ERROR)[$key];
    }
}
