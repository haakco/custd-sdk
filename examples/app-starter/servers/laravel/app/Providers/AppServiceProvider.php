<?php

declare(strict_types=1);

namespace App\Providers;

use App\Services\MemoryTaskStore;
use App\Services\PostgresTaskStore;
use App\Services\TaskService;
use App\Services\TaskStore;
use HaakCo\Custd\App\AppUserGateway;
use HaakCo\Custd\App\AppUserGatewayImports;
use HaakCo\Custd\App\AppUserImportField;
use HaakCo\Custd\CustdClient;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\ServiceProvider;

final class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(CustdClient::class, static fn (): CustdClient => CustdClient::fromEnvironment());

        $this->app->singleton(TaskStore::class, static function (): TaskStore {
            $databaseUrl = env('DATABASE_URL');
            if (is_string($databaseUrl) && trim($databaseUrl) !== '') {
                return new PostgresTaskStore(DB::connection('pgsql'));
            }

            return new MemoryTaskStore();
        });

        $this->app->singleton(
            TaskService::class,
            static fn ($app): TaskService => new TaskService(
                $app->make(CustdClient::class),
                $app->make(TaskStore::class),
            ),
        );

        $this->app->singleton(AppUserGateway::class, static function ($app): AppUserGateway {
            $tasks = $app->make(TaskService::class);

            return new AppUserGateway($app->make(CustdClient::class)->app(), new AppUserGatewayImports(
                fields: [new AppUserImportField('title', 'string', required: true, label: 'Task title')],
                onCommitted: $tasks->createImportedTasks(...),
                onUndone: $tasks->deleteImportedTasks(...),
            ));
        });
    }
}
