<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Admin\AdminProblemException;
use HaakCo\Custd\Admin\AuthProject\DeletionSite;
use HaakCo\Custd\Admin\AuthProject\EnvironmentDeletionRequest;
use HaakCo\Custd\Admin\AuthProject\ProjectDeletionRequest;
use HaakCo\Custd\Admin\AuthProject\RequestOptions;
use HaakCo\Custd\Admin\AuthProjectClient;
use HaakCo\Custd\CustdClient;
use PHPUnit\Framework\TestCase;

/** AuthProjectDeletionTest proves the deletes of an environment, a project and a linked site, and their previews. */
final class AuthProjectDeletionTest extends TestCase
{
    private const PROJECT = 'http://localhost:8080/api/v1/admin/auth-projects/project-1';

    private const ENVIRONMENT = self::PROJECT . '/environments/environment-1';

    private const SHOP = '01957abc-0000-7000-8000-000000000002';

    private const OWNER = '01957abc-0000-7000-8000-0000000000aa';

    /** @var list<array{method: string, url: string, body: mixed, owner: mixed}> */
    private array $calls = [];

    public function testPreviewsNameSitesAndRefusal(): void
    {
        $options = new RequestOptions(owningUserUuid: self::OWNER);
        $environment = $this->projects('environmentPreview')->previewEnvironmentDeletion('project-1', 'environment-1', $options);
        self::assertSame(AuthProjectClient::LOGIN_ADDRESS_HELD_CODE, $environment->refusal);
        self::assertTrue($environment->canDeleteLinkedSites);
        self::assertSame(3, $environment->releases);
        self::assertSame([7, 0], array_map(static fn (DeletionSite $site): int => $site->errorIssues, $environment->linkedSites));
        self::assertSame('Acme app', $environment->managedSites[0]->name);

        $project = $this->projects('projectPreview')->previewProjectDeletion('project-1', $options);
        self::assertNull($project->refusal);
        self::assertFalse($project->canDeleteLinkedSites);
        self::assertSame(1, $project->released->environments);
        self::assertSame(
            [
                ['method' => 'GET', 'url' => self::ENVIRONMENT . '/deletion-preview', 'body' => null, 'owner' => self::OWNER],
                ['method' => 'GET', 'url' => self::PROJECT . '/deletion-preview', 'body' => null, 'owner' => self::OWNER],
            ],
            $this->calls,
        );
    }

    public function testDeletesNameLinkedSites(): void
    {
        $environment = $this->projects('environmentReceipt')
            ->deleteEnvironment('project-1', 'environment-1', new EnvironmentDeletionRequest('staging', [self::SHOP]));
        self::assertSame(self::SHOP, $environment->deletedLinkedSites[0]->siteUuid);
        self::assertSame('Acme blog', $environment->activeSites[0]->name);

        $project = $this->projects('projectReceipt')->deleteProject('project-1', new ProjectDeletionRequest('acme'));
        self::assertCount(1, $project->deletedLinkedSites);
        self::assertCount(1, $project->activeSites);
        self::assertSame(
            [['confirmSlug' => 'staging', 'deleteLinkedSiteUuids' => [self::SHOP]], ['confirmSlug' => 'acme']],
            array_column($this->calls, 'body'),
        );
    }

    public function testDeletesOneLinkedSite(): void
    {
        $site = $this->projects('deletedSite')
            ->deleteEnvironmentLinkedSite('project-1', 'environment-1', self::SHOP, new RequestOptions(owningUserUuid: self::OWNER));
        self::assertSame([self::SHOP, 7], [$site->siteUuid, $site->errorIssues]);
        self::assertSame(
            [['method' => 'DELETE', 'url' => self::ENVIRONMENT . '/linked-sites/' . self::SHOP, 'body' => null, 'owner' => self::OWNER]],
            $this->calls,
        );

        try {
            $this->projects('linkedSiteChanged', 409)->deleteEnvironmentLinkedSite('project-1', 'environment-1', self::SHOP);
            self::fail('accepted a refusal');
        } catch (AdminProblemException $error) {
            self::assertSame(AuthProjectClient::LINKED_SITE_CHANGED_CODE, $error->problem->code);
        }
    }

    private function projects(string $answer, int $status = 200): AuthProjectClient
    {
        $answers = json_decode(
            (string) file_get_contents(__DIR__ . '/../../contract-fixtures/auth-project-deletion.json'),
            false,
            flags: JSON_THROW_ON_ERROR,
        );
        $body = json_encode($answers->{$answer}, JSON_THROW_ON_ERROR);

        return (new CustdClient('http://localhost:8080', 'token', [
            'admin_http_client' => function (string $method, string $url, mixed $sent, string $token, array $headers = []) use ($status, $body): array {
                $this->calls[] = [
                    'method' => $method, 'url' => $url, 'body' => $sent,
                    'owner' => $headers['X-Custd-Owning-User-UUID'] ?? null,
                ];

                return ['status' => $status, 'body' => $body];
            },
        ]))->adminAuthProjects();
    }
}
