<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Admin\AdminProblemException;
use HaakCo\Custd\Admin\DomainRelease\DomainHoldingInUse;
use HaakCo\Custd\Admin\DomainRelease\DomainHoldingState;
use HaakCo\Custd\Admin\DomainRelease\DomainHoldingSurface;
use HaakCo\Custd\Admin\DomainRelease\DomainReleaseProblemCode;
use HaakCo\Custd\Admin\DomainRelease\DomainReleaseRequest;
use HaakCo\Custd\CustdClient;
use PHPUnit\Framework\TestCase;

/** Replays contract-fixtures/domain-releases.json through the staff domain release calls. */
final class DomainReleaseClientTest extends TestCase
{
    private const BASE = 'http://localhost:8080';

    /** @var list<array{route: string, body: mixed}> */
    private array $calls = [];

    public function testListsTheHoldersThenReleasesOneCompanysHoldings(): void
    {
        $holders = $this->client(200, self::fixture('holders'))->adminDomainReleases()
            ->listDomainHolders('www.avantetravel.co.za');
        $released = $this->client(200, self::fixture('release'))->adminDomainReleases()
            ->releaseDomain(new DomainReleaseRequest('www.avantetravel.co.za', 'avante', 'Owner proved it elsewhere'));

        self::assertSame(DomainHoldingSurface::APP, $holders->holders[0]->surface);
        self::assertNull($holders->holders[0]->inUse);
        self::assertNotNull($holders->holders[0]->permanent);
        self::assertSame(DomainHoldingInUse::MAIL_ROUTES_HERE, $holders->holders[1]->inUse);
        self::assertSame(DomainHoldingState::RELEASED, $released->holdings[0]->state);
        self::assertSame('avante', $released->companySlug);
        $admin = self::BASE . '/api/v1/admin';
        self::assertSame([
            "GET {$admin}/domain-holders?name=www.avantetravel.co.za",
            "POST {$admin}/domain-releases",
        ], array_column($this->calls, 'route'));
        self::assertSame(
            ['name' => 'www.avantetravel.co.za', 'companySlug' => 'avante', 'reason' => 'Owner proved it elsewhere'],
            $this->calls[1]['body'],
        );
    }

    public function testANameNobodyHoldsIsAnEmptyList(): void
    {
        $holders = $this->client(200, self::fixture('emptyHolders'))->adminDomainReleases()
            ->listDomainHolders('nobody.example.com');

        self::assertSame([], $holders->holders);
    }

    public function testRefusalCarriesItsCode(): void
    {
        try {
            $this->client(409, self::fixture('inUseProblem'))->adminDomainReleases()
                ->releaseDomain(new DomainReleaseRequest('www.avantetravel.co.za', 'avante', 'r'));
            self::fail('expected a refusal');
        } catch (AdminProblemException $refusal) {
            self::assertSame(409, $refusal->status);
            self::assertSame(DomainReleaseProblemCode::IN_USE, $refusal->problem->code);
        }
    }

    private function client(int $status, mixed $body): CustdClient
    {
        $transport = function (string $method, string $url, mixed $sent) use ($status, $body): array {
            $this->calls[] = ['route' => "{$method} {$url}", 'body' => $sent];

            return ['status' => $status, 'body' => $body === null ? '' : json_encode($body, JSON_THROW_ON_ERROR), 'headers' => []];
        };

        return new CustdClient(self::BASE, 'token', ['admin_http_client' => $transport]);
    }

    private static function fixture(string $key): mixed
    {
        $contents = file_get_contents(__DIR__ . '/../../contract-fixtures/domain-releases.json');
        self::assertIsString($contents);

        return json_decode($contents, true, flags: JSON_THROW_ON_ERROR)[$key];
    }
}
