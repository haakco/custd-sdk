<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Admin\AdminProblemException;
use HaakCo\Custd\Admin\CompanyDomain\CompanyDomainCreateRequest;
use HaakCo\Custd\Admin\CompanyDomain\CompanyDomainProblemCode;
use HaakCo\Custd\Admin\CompanyDomain\CompanyDomainProofMethod;
use HaakCo\Custd\Admin\CompanyDomain\CompanyDomainScope;
use HaakCo\Custd\Admin\CompanyDomain\CompanyDomainState;
use HaakCo\Custd\CustdClient;
use PHPUnit\Framework\TestCase;

/** Replays contract-fixtures/company-domains.json through the company domain calls. */
final class CompanyDomainClientTest extends TestCase
{
    private const BASE = 'http://localhost:8080';

    /** @var list<array{route: string, body: mixed}> */
    private array $calls = [];

    public function testListsAddsChecksAndRemovesTheCallersDomains(): void
    {
        $list = $this->client(200, self::fixture('list'))->adminDomains()->list();
        $added = $this->client(201, self::fixture('unproven'))->adminDomains()
            ->add(new CompanyDomainCreateRequest('www.avantetravel.co.za', CompanyDomainScope::DOMAIN));
        $this->client(200, self::fixture('unproven'))->adminDomains()->get('d/1');
        $checked = $this->client(200, self::fixture('unproven'))->adminDomains()->check('d-1');
        $this->client(204, null)->adminDomains()->remove('d-1');

        self::assertSame(CompanyDomainProofMethod::DNS, $list->domains[0]->provenBy);
        self::assertSame(CompanyDomainState::UNPROVEN, $list->domains[1]->state);
        self::assertNull($list->domains[1]->provenAt);
        self::assertSame('TXT', $added->record->type);
        self::assertSame('_custd-challenge.avantetravel.co.za', $added->record->name);
        self::assertSame('custd-domain-verification=Zx81kQ', $added->record->value);
        self::assertStringContainsString('No TXT record', (string) $checked->lastCheckFailure);
        $domains = self::BASE . '/api/v1/domains';
        self::assertSame([
            "GET {$domains}",
            "POST {$domains}",
            "GET {$domains}/d%2F1",
            "POST {$domains}/d-1/check",
            "DELETE {$domains}/d-1",
        ], array_column($this->calls, 'route'));
        self::assertSame([
            null,
            ['name' => 'www.avantetravel.co.za', 'scope' => 'domain'],
            null,
            null,
            null,
        ], array_column($this->calls, 'body'));
    }

    public function testStaffApproveAndWithdrawAnotherCompanysDomain(): void
    {
        $approved = $this->client(200, self::fixture('proven'))->adminDomains()->approve('d-1', 'acme');
        $this->client(200, self::fixture('unproven'))->adminDomains()->withdrawApproval('d-1', 'acme');
        $empty = $this->client(200, self::fixture('emptyList'))->adminDomains()->list('acme');
        $this->client(201, self::fixture('unproven'))->adminDomains()->add(new CompanyDomainCreateRequest('avantetravel.co.za'), 'acme');

        self::assertSame(CompanyDomainState::PROVEN, $approved->state);
        self::assertSame(CompanyDomainProofMethod::OPERATOR, $approved->provenBy);
        self::assertSame([], $empty->domains);
        $domains = self::BASE . '/api/v1/domains';
        self::assertSame([
            "POST {$domains}/d-1/approval?companySlug=acme",
            "DELETE {$domains}/d-1/approval?companySlug=acme",
            "GET {$domains}?companySlug=acme",
            "POST {$domains}?companySlug=acme",
        ], array_column($this->calls, 'route'));
        self::assertSame(['name' => 'avantetravel.co.za'], $this->calls[3]['body']);
    }

    public function testRefusalCarriesItsCode(): void
    {
        try {
            $this->client(422, self::fixture('publicSuffixProblem'))->adminDomains()->add(new CompanyDomainCreateRequest('co.za'));
            self::fail('expected a refusal');
        } catch (AdminProblemException $refusal) {
            self::assertSame(422, $refusal->status);
            self::assertSame(CompanyDomainProblemCode::PUBLIC_SUFFIX, $refusal->problem->code);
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
        $contents = file_get_contents(__DIR__ . '/../../contract-fixtures/company-domains.json');
        self::assertIsString($contents);

        return json_decode($contents, true, flags: JSON_THROW_ON_ERROR)[$key];
    }
}
