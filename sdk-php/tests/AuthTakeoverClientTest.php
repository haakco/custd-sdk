<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Admin\AuthProject\EnvironmentAccountWebhookUpsertRequest;
use HaakCo\Custd\Admin\AuthProject\OrganisationPolicyUpdateRequest;
use HaakCo\Custd\Admin\AuthProject\PrincipalImportRequest;
use HaakCo\Custd\Admin\AuthProject\PrincipalImportRow;
use HaakCo\Custd\CustdClient;
use PHPUnit\Framework\TestCase;

final class AuthTakeoverClientTest extends TestCase
{
    private const BASE = 'http://localhost:8080';

    private const PROJ = '01950000-0000-7000-8000-000000000020';

    private const ENV = '01950000-0000-7000-8000-000000000030';

    private const ORG = '01950000-0000-7000-8000-000000000001';

    /** @var list<array{route: string, body: mixed}> */
    private array $calls = [];

    public function testImportOrganisationAndAccountWebhookOperations(): void
    {
        $imported = $this->client(200, self::fixture('importResponse'))->adminAuthProjects()->importApplicationPrincipals(
            self::PROJ,
            self::ENV,
            new PrincipalImportRequest([
                new PrincipalImportRow('alice@example.com', 'Alice', 'Clinician', '$2b$10$hash', 'member', null, self::ORG),
            ]),
        );
        self::assertSame(1, $imported->created);
        self::assertSame('created', $imported->results[0]->status);

        $orgResponse = json_encode([
            'organisationId' => self::ORG,
            'slug' => 'clinic',
            'name' => 'Clinic',
            'identityPoolId' => 'pool-1',
            'mfaRequired' => true,
        ], JSON_THROW_ON_ERROR);
        $org = $this->client(200, $orgResponse)->adminAuthProjects()->updateAuthProjectOrganisation(
            self::PROJ,
            self::ENV,
            self::ORG,
            new OrganisationPolicyUpdateRequest(true),
        );
        self::assertTrue($org->mfaRequired);

        $webhook = $this->client(200, self::fixture('accountWebhook'))->adminAuthProjects()->getAuthProjectAccountWebhook(
            self::PROJ,
            self::ENV,
        );
        self::assertTrue($webhook->enabled);
        self::assertContains('principal.suspended', $webhook->eventTypes);

        $upserted = $this->client(200, self::fixture('accountWebhook'))->adminAuthProjects()->upsertAuthProjectAccountWebhook(
            self::PROJ,
            self::ENV,
            new EnvironmentAccountWebhookUpsertRequest(
                'https://app.example.com/webhooks/custd-account',
                true,
                ['principal.suspended', 'principal.restored', 'principal.erased', 'email.primary_changed'],
            ),
        );
        self::assertSame('https://app.example.com/webhooks/custd-account', $upserted->endpointUrl);

        $base = self::BASE . '/api/v1/admin/auth-projects/' . self::PROJ . '/environments/' . self::ENV;
        self::assertSame([
            "POST {$base}/principals/import",
            "PATCH {$base}/organisations/" . self::ORG,
            "GET {$base}/account-webhooks",
            "PUT {$base}/account-webhooks",
        ], array_column($this->calls, 'route'));
    }

    public function testPrincipalImportFromCsvParsesTypedRows(): void
    {
        $csv = "email,first_name,last_name,password_hash,role,roles,organisation_id\n"
            . "alice@example.com,Alice,Clinician,\$2b\$10\$abc,member,admin;clinician," . self::ORG . "\n";

        $request = PrincipalImportRequest::fromCsv($csv);
        self::assertCount(1, $request->rows);
        self::assertSame('alice@example.com', $request->rows[0]->email);
        self::assertSame('Alice', $request->rows[0]->firstName);
        self::assertSame('Clinician', $request->rows[0]->lastName);
        self::assertSame(['admin', 'clinician'], $request->rows[0]->roles);
        self::assertSame(self::ORG, $request->rows[0]->organisationId);
    }

    private function client(int $status, string $body): CustdClient
    {
        $transport = function (string $method, string $url, mixed $sent) use ($status, $body): array {
            $this->calls[] = ['route' => "{$method} {$url}", 'body' => $sent];

            return ['status' => $status, 'headers' => ['content-type' => 'application/json'], 'body' => $body];
        };

        return new CustdClient(self::BASE, 'admin-token', ['admin_http_client' => $transport]);
    }

    private static function fixture(string $key): string
    {
        $decoded = json_decode(
            (string) file_get_contents(__DIR__ . '/../../contract-fixtures/auth-takeover.json'),
            true,
            512,
            JSON_THROW_ON_ERROR,
        );
        self::assertIsArray($decoded);
        self::assertArrayHasKey($key, $decoded);

        return json_encode($decoded[$key], JSON_THROW_ON_ERROR);
    }
}
