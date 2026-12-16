<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Admin\AdminProblemException;
use HaakCo\Custd\Admin\CompanyDomain\CompanyDomainProblemCode;
use HaakCo\Custd\Admin\CompanyDomain\TakeoverRefusal;
use HaakCo\Custd\Admin\DomainRelease\DomainHoldingState;
use HaakCo\Custd\Admin\DomainRelease\DomainHoldingSurface;
use HaakCo\Custd\CustdClient;
use PHPUnit\Framework\TestCase;

/** Replays contract-fixtures/domain-takeover.json through the company domain takeover calls. */
final class CompanyDomainTakeoverTest extends TestCase
{
    private const BASE = 'http://localhost:8080';

    /** @var list<array{route: string, body: mixed}> */
    private array $calls = [];

    public function testPreviewsTheTakeoverThenTakesOver(): void
    {
        $preview = $this->client(200, self::fixture('preview'))->adminDomains()->previewTakeover('d/1', 'acme');
        $taken = $this->client(200, self::fixture('takeOver'))->adminDomains()->takeOver('d-1');

        [$takeable, $refused] = $preview->holdings;
        self::assertSame('avantetravel.co.za', $preview->domain);
        self::assertNull($takeable->refusal);
        self::assertSame(DomainHoldingSurface::APP, $takeable->surface);
        self::assertSame(TakeoverRefusal::RECORD_PUBLISHED, $refused->refusal);
        self::assertStringContainsString('still published', (string) $refused->refusalDetail);
        self::assertSame(DomainHoldingState::RELEASED, $taken->holdings[0]->state);
        self::assertSame(DomainHoldingState::RELEASING, $taken->holdings[1]->state);
        $domains = self::BASE . '/api/v1/domains';
        self::assertSame([
            "GET {$domains}/d%2F1/take-over?companySlug=acme",
            "POST {$domains}/d-1/take-over",
        ], array_column($this->calls, 'route'));
        self::assertNull($this->calls[1]['body']);
    }

    public function testNoHoldingsIsAnEmptyList(): void
    {
        $preview = $this->client(200, self::fixture('emptyPreview'))->adminDomains()->previewTakeover('d-1');

        self::assertSame([], $preview->holdings);
    }

    public function testRefusalsCarryTheirCodes(): void
    {
        foreach (['refusedProblem' => CompanyDomainProblemCode::TAKEOVER_REFUSED, 'proofMissingProblem' => CompanyDomainProblemCode::PROOF_MISSING] as $key => $code) {
            try {
                $this->client(409, self::fixture($key))->adminDomains()->takeOver('d-1');
                self::fail('expected a refusal');
            } catch (AdminProblemException $refusal) {
                self::assertSame(409, $refusal->status);
                self::assertSame($code, $refusal->problem->code);
            }
        }
    }

    private function client(int $status, mixed $body): CustdClient
    {
        $transport = function (string $method, string $url, mixed $sent) use ($status, $body): array {
            $this->calls[] = ['route' => "{$method} {$url}", 'body' => $sent];

            return ['status' => $status, 'body' => json_encode($body, JSON_THROW_ON_ERROR), 'headers' => []];
        };

        return new CustdClient(self::BASE, 'token', ['admin_http_client' => $transport]);
    }

    private static function fixture(string $key): mixed
    {
        $contents = file_get_contents(__DIR__ . '/../../contract-fixtures/domain-takeover.json');
        self::assertIsString($contents);

        return json_decode($contents, true, flags: JSON_THROW_ON_ERROR)[$key];
    }
}
