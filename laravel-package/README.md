# Custd Laravel Package

First-party Laravel integration for Custd: a service provider, the `Custd`
facade, a queued `SendCustdEvent` job, and a publishable `config/custd.php`,
all wrapping the shared `haakco/custd-sdk` PHP client.

## Compatibility

Targets the canonical ingest endpoint `POST /api/v1/events`. Requires PHP `>=8.3`
and Laravel `^11 || ^12 || ^13`.

## Install

`haakco/custd-laravel` ships from its own public mirror repo
(`haakco/custd-sdk-laravel`), split from the monorepo on each release. We do
**not** use Packagist — install from GitHub via Composer VCS. The repos are
public, so no Composer auth token is required. Add the mirror **and** the SDK
repo so the transitive `haakco/custd-sdk` dependency resolves:

```json
{
  "repositories": [
    { "type": "vcs", "url": "https://github.com/haakco/custd-sdk-laravel" },
    { "type": "vcs", "url": "https://github.com/haakco/custd-sdk" }
  ],
  "require": {
    "haakco/custd-laravel": "^3.0"
  }
}
```

```bash
composer require haakco/custd-laravel:^3.0
```

The service provider and `Custd` facade are auto-discovered. Publish the config:

```bash
php artisan vendor:publish --tag=custd-config
```

## Configure

`config/custd.php` reads from env. A typical OAuth2 producer setup:

```php
// config/custd.php (published)
return [
    'base_url' => env('CUSTD_BASE_URL'),
    'token'    => env('CUSTD_TOKEN'), // static-token alternative to oauth
    'oauth' => [
        'client_id'     => env('CUSTD_CLIENT_ID'),
        'client_secret' => env('CUSTD_CLIENT_SECRET'),
        'token_url'     => env('CUSTD_TOKEN_URL'),
        'audience'      => env('CUSTD_AUDIENCE', 'custd'),
        'scopes'        => ['events.write'],
    ],
    'batch' => ['max_batch_size' => 25],
    'queue' => ['enabled' => true, 'max_size' => 1000, 'store' => 'file', 'path' => storage_path('custd-queue')],
    'job'   => ['tries' => 3, 'backoff' => 10],
];
```

## Usage

Send an event synchronously via the facade:

```php
use HaakCo\LaravelCustd\Facades\Custd;

Custd::track([
    'eventTypeSlug' => 'page-view',
    'schemaVersion' => '1.0.0',
    'timestamp'     => now()->toIso8601String(),
    'companySlug'   => 'acme',
    'context'       => ['page' => ['url' => 'https://example.com']],
    'payload'       => ['example' => true],
]);
```

Or off-load to the queue with the bundled job:

```php
use HaakCo\LaravelCustd\Jobs\SendCustdEvent;

SendCustdEvent::dispatch([
    'eventTypeSlug' => 'page-view',
    'schemaVersion' => '1.0.0',
    'timestamp'     => now()->toIso8601String(),
    'companySlug'   => 'acme',
    'context'       => ['page' => ['url' => 'https://example.com']],
    'payload'       => ['example' => true],
]);
```

`SendCustdEvent` honours `custd.job.tries` / `custd.job.backoff` and resolves the
shared `CustdClient` from the container, so retries and queue backpressure are
handled by the SDK. The container also binds `HaakCo\Custd\CustdClient` directly
if you prefer constructor injection over the facade.

## Error tracking

Send the exceptions Laravel reports to Custd error tracking. Create a server Site in Custd (no allowed
origins), keep its write key in your secret manager, and set:

```dotenv
CUSTD_ERROR_WRITE_KEY=site_pk_...
CUSTD_ERROR_RELEASE=my-app@1.4.0   # optional
CUSTD_ERROR_COMMIT=0a1b2c3d4e5f    # optional: the commit this build was made from
CUSTD_ERROR_REPO_PATH=api          # optional: the application's folder, when it is not the repository's root
CUSTD_ERROR_RESEND=true            # optional: send a report again through your queue, when a queue worker runs
# CUSTD_ERROR_ENVIRONMENT defaults to APP_ENV
```

Then register the reporter where Laravel configures exceptions:

```php
// bootstrap/app.php
use HaakCo\LaravelCustd\ErrorReporter;

->withExceptions(function (Exceptions $exceptions): void {
    ErrorReporter::handles($exceptions);
})
```

Laravel still logs every exception as before, and exceptions it does not report (validation, 404 and
so on) are not sent. Only the exception class, the commit, and code locations leave the application (file,
line, function and whether it is your own code or `vendor/`): no message, argument, request or user. Paths are relative to `custd.errors.repo_root`, which is
`base_path()`, so the server's own folders are never sent. If you published `config/custd.php` before
3.222.0, add its new `errors` keys. One request or one queued job sends at most 20
errors, each with a two-second limit. Without a write key, error tracking is off.

With `CUSTD_ERROR_RESEND=true`, a report that got no answer, 429 or 5xx goes on your default queue and is sent again, at
most three times. An outage adds at most ten reports a minute to the queue. Turn it on only when a queue worker runs. It
does nothing with a queue that runs jobs inside the request (`sync`, `deferred`, `background`).

## Durable workflows and app reviews

Bind the SDK's handler in a service provider, with a result store that writes to your database:

```php
$this->app->singleton(Handler::class, fn ($app) => new Handler(
    secret: config('services.custd.workflow_secret'),
    results: $app->make(DatabaseResultStore::class),
    step: $app->make(RunStep::class)(...),
));
```

Then add the route to `routes/api.php`. A route with CSRF protection refuses the calls.

```php
Route::post('/custd/workflows', AnswerWorkflowCalls::class);
```

[The result store and what a step may answer](https://github.com/haakco/custd-sdk/blob/main/docs/workflows.md).

## Slow pages and queries

Set one secret, and slow pages, slow queries and failing routes show in Custd under **Logs and traces > Problems**:

```dotenv
CUSTD_TRACE_KEY=site_tk_...
```

That is all: no code and no middleware to add. Keep the key in your secret manager, and never put it in a browser or a
mobile app. Without a key nothing is recorded. With a key or server URL that is not valid nothing is recorded either, and
your log gets a warning, at most once an hour.

| Optional setting | Meaning | Default |
| --- | --- | --- |
| `CUSTD_TRACE_SAMPLE` | The part of all requests that is sent, 0 to 1. | `0.01` |
| `CUSTD_TRACE_SLOW_MS` | Requests that take this long are always sent, and queued jobs that take 10 times this long. | `500` |

Requests that fail, or report an error, are always sent too. An Octane or queue worker sends at most 120 slow or failed
ones a minute; PHP-FPM starts fresh for each request, so it has no such limit. Queued jobs are recorded in the same way.
A job has not failed when it is released to try again with `release()`, or throws an exception that your application
never reports (`ShouldntReport`, `dontReport()`). A job that calls `fail()` has, and so has an answer of 500 or higher.
The service is named after `APP_NAME`, and the environment, release and commit are those of error tracking above.

Custd gets the route template (`/users/{user}`), the method, the status, how long it took, and each query with its
values replaced by `?`. It never gets addresses, query values, headers, bodies, users or exception messages. Health
checks (`/up`, `/metrics`, `/health`, `/healthz`, `/health/...`, and the same for `ready` and `live`) are left out.

The trace is sent once, after the response, with a two-second limit. If that fails it is lost, and your application does
not notice. After a failed send, or one that took longer than half a second, nothing is sent for 30 seconds, because the
worker waits for each send before it takes the next request. An error that is captured during a traced request links to its
trace.
