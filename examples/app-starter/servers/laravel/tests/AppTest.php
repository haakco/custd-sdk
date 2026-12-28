<?php

declare(strict_types=1);

namespace Tests;

use HaakCo\Custd\CustdClient;
use HaakCo\Custd\Testing\FakeCustd;
use HaakCo\Custd\Testing\FakeTokenOptions;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Foundation\Testing\TestCase;
use Illuminate\Support\Facades\Artisan;
use PHPUnit\Framework\Attributes\DataProvider;

/** A fake Custd and a database in memory, so these tests need no network and no PostgreSQL. */
final class AppTest extends TestCase
{
    use RefreshDatabase;

    private FakeCustd $custd;

    protected function setUp(): void
    {
        parent::setUp();
        $this->custd = new FakeCustd();
        $this->app->instance(CustdClient::class, $this->custd->client());
    }

    private function signIn(string $organisation): string
    {
        return $this->custd->mintToken(new FakeTokenOptions(
            subject: 'user-1',
            organisationId: $organisation,
            role: 'member',
            roles: ['member'],
        ));
    }

    public function testKeepsTasksInsideOneOrganisation(): void
    {
        $alpha = $this->signIn('org-alpha');
        $this->withToken($alpha)->postJson('/api/tasks', ['title' => 'Ship it'])->assertCreated();
        $this->withToken($alpha)->getJson('/api/tasks')->assertJsonPath('tasks.0.title', 'Ship it');
        $this->withToken($this->signIn('org-beta'))->getJson('/api/tasks')->assertExactJson(['tasks' => []]);
    }

    #[DataProvider('refusals')]
    public function testRefuses(bool $signedIn, string $method, string $path, string $body, int $status): void
    {
        $token = $signedIn ? $this->signIn('org-alpha') : '';
        $this->withToken($token)->call(
            $method,
            $path,
            server: $this->transformHeadersToServerVars([]),
            content: $body,
        )->assertStatus($status);
    }

    /** @return array<string, array{bool, string, string, string, int}> */
    public static function refusals(): array
    {
        return [
            'no sign-in' => [false, 'GET', '/api/tasks', '', 401],
            'unknown path' => [true, 'GET', '/api/unknown', '', 404],
            'blank title' => [true, 'POST', '/api/tasks', '{"title":" "}', 400],
            'not an object' => [true, 'POST', '/api/tasks', '[]', 400],
            'member deletes' => [true, 'DELETE', '/api/tasks/task-1', '', 403],
        ];
    }

    public function testDailyDigestCountsTasks(): void
    {
        $token = $this->signIn('org-alpha');
        $this->withToken($token)->postJson('/api/tasks', ['title' => 'Open'])->assertCreated();
        $done = $this->withToken($token)->postJson('/api/tasks', ['title' => 'Done'])->json('task.id');
        $this->withToken($token)->postJson("/api/tasks/{$done}/complete")->assertJsonPath('task.completed', true);

        self::assertSame(0, Artisan::call('app:daily-digest'));
        $report = json_decode(Artisan::output(), true, flags: JSON_THROW_ON_ERROR);
        self::assertSame([2, 1, 1, 0], [
            $report['totalTasks'], $report['openTasks'], $report['completedTasks'], $report['notified'],
        ]);
    }
}
