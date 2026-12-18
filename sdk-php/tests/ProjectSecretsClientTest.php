<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\CustdClient;
use HaakCo\Custd\ProjectSecrets\CreateBindingRequest;
use HaakCo\Custd\ProjectSecrets\PutSecretRequest;
use PHPUnit\Framework\TestCase;

final class ProjectSecretsClientTest extends TestCase
{
    private const BASE = 'http://localhost:8080';

    private const COMPANY = '01950000-0000-7000-8000-000000000010';

    private const PROJ = '01950000-0000-7000-8000-000000000020';

    private const ENV = '01950000-0000-7000-8000-000000000030';

    private const SECRET = '01950000-0000-7000-8000-000000000801';

    private const BINDING = '01950000-0000-7000-8000-000000000803';

    /** @var list<array{route: string, body: mixed}> */
    private array $calls = [];

    public function testAllFiveProjectSecretOperations(): void
    {
        $put = $this->client(201, self::fixture('secretMetadata'))->projectSecrets()->putProjectSecret(
            self::PROJ,
            self::ENV,
            'openai-vision',
            new PutSecretRequest('OpenAI vision API key', 'sk-example-never-returned', self::COMPANY),
            self::COMPANY,
        );
        self::assertSame('openai-vision', $put->name);
        self::assertSame(1, $put->currentVersionNumber);

        $list = $this->client(200, self::fixture('listSecretsResponse'))->projectSecrets()->listProjectSecrets(
            self::PROJ,
            self::ENV,
            self::COMPANY,
        );
        self::assertSame([], $list->secrets);

        $binding = $this->client(201, self::fixture('bindingMetadata'))->projectSecrets()->createProjectSecretBinding(
            self::PROJ,
            self::ENV,
            self::SECRET,
            new CreateBindingRequest('processing-api', 'processing_vision_openai', self::COMPANY),
            self::COMPANY,
        );
        self::assertSame('processing-api', $binding->consumerService);

        $revoked = $this->client(200, self::fixture('revokeBindingResponse'))->projectSecrets()->revokeProjectSecretBinding(
            self::PROJ,
            self::ENV,
            self::SECRET,
            self::BINDING,
            self::COMPANY,
        );
        self::assertTrue($revoked->revoked);

        $deleted = $this->client(200, self::fixture('deleteSecretResponse'))->projectSecrets()->deleteProjectSecret(
            self::PROJ,
            self::ENV,
            self::SECRET,
            self::COMPANY,
        );
        self::assertTrue($deleted->deleted);
        self::assertSame(1, $deleted->deletedObjects);

        $root = self::BASE . '/api/v1/project-secrets/projects/' . self::PROJ . '/environments/' . self::ENV . '/secrets';
        $q = '?companyId=' . self::COMPANY;
        self::assertSame([
            "PUT {$root}/openai-vision{$q}",
            "GET {$root}{$q}",
            "POST {$root}/" . self::SECRET . "/bindings{$q}",
            "DELETE {$root}/" . self::SECRET . '/bindings/' . self::BINDING . $q,
            "DELETE {$root}/" . self::SECRET . $q,
        ], array_column($this->calls, 'route'));
    }

    private function client(int $status, string $body): CustdClient
    {
        $transport = function (string $method, string $url, mixed $sent) use ($status, $body): array {
            $this->calls[] = ['route' => "{$method} {$url}", 'body' => $sent];

            return ['status' => $status, 'headers' => ['content-type' => 'application/json'], 'body' => $body];
        };

        return new CustdClient(self::BASE, 'app-server-token', ['admin_http_client' => $transport]);
    }

    private static function fixture(string $key): string
    {
        $decoded = json_decode(
            (string) file_get_contents(__DIR__ . '/../../contract-fixtures/project-secrets.json'),
            true,
            512,
            JSON_THROW_ON_ERROR,
        );
        self::assertIsArray($decoded);
        self::assertArrayHasKey($key, $decoded);

        return json_encode($decoded[$key], JSON_THROW_ON_ERROR);
    }
}
