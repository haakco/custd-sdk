<?php

declare(strict_types=1);

namespace App\Providers;

use App\Custd\TaskImports;
use App\Http\Middleware\SignedIn;
use HaakCo\Custd\App\AppUserGateway;
use HaakCo\Custd\App\AppUserGatewayImports;
use HaakCo\Custd\App\AppUserImportField;
use HaakCo\Custd\CustdClient;
use Illuminate\Database\LostConnectionException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\ServiceProvider;

final class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(CustdClient::class, static fn (): CustdClient => CustdClient::fromEnvironment());
        $this->app->bind(AppUserGateway::class, static function ($app): AppUserGateway {
            $imports = $app->make(TaskImports::class);

            return new AppUserGateway($app->make(CustdClient::class)->app(), new AppUserGatewayImports(
                fields: [new AppUserImportField('title', 'string', required: true, label: 'Task title')],
                onCommitted: $imports->create(...),
                onUndone: $imports->delete(...),
            ), $app->make('request')->attributes->get(SignedIn::VERIFIER));
        });
    }

    public function boot(): void
    {
        // Laravel sends a query again when the connection is lost, even if the first one was already saved. That
        // would undo a toggle. Failing is safe: the next request has a new connection.
        DB::connection()->setReconnector(static function (): never {
            throw new LostConnectionException('The database connection was lost. The change may have been saved.');
        });
    }
}
