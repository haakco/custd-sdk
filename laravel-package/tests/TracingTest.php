<?php

declare(strict_types=1);

namespace HaakCo\LaravelCustd\Tests;

use HaakCo\Custd\ErrorTracking\Config as ErrorConfig;
use HaakCo\Custd\ErrorTracking\DeliveryRequest;
use HaakCo\Custd\Tracing\Client;
use HaakCo\Custd\Tracing\Config;
use HaakCo\Custd\Tracing\Delivery;
use HaakCo\LaravelCustd\CustdServiceProvider;
use HaakCo\LaravelCustd\ErrorReporter;
use HaakCo\LaravelCustd\RequestTracer;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Debug\ExceptionHandler;
use Illuminate\Contracts\Debug\ShouldntReport;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Http\Response;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Lottery;
use Orchestra\Testbench\TestCase;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Component\HttpKernel\Exception\HttpException;

final class TracingTest extends TestCase
{
    private const CALLER = "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01";

    private float $random = 0.0;

    private int $nowNs = 1_798_621_200_000_000_000;

    /** @var list<Delivery> */
    private array $deliveries = [];

    /** @var list<array<string, mixed>> */
    private array $errors = [];

    public function testARequestIsSentWithItsQueriesAfterTheResponse(): void
    {
        $sentDuringTheRequest = null;
        Route::get("/users/{user}/{tab?}", function () use (&$sentDuringTheRequest): string {
            DB::select("select ? as email, 'jane@example.com' as other", ["bound@example.com"]);
            $sentDuringTheRequest = count($this->deliveries);

            return "ok";
        });

        $this->get("/users/4711?token=secret", ["traceparent" => self::CALLER, "X-Private" => "header-value"])->assertOk();

        $this->assertSame(0, $sentDuringTheRequest);
        $this->assertCount(1, $this->deliveries);
        [$request, $query] = $this->spans(0);
        $this->assertSame("GET /users/{user}/{tab}", $request["name"]);
        $this->assertSame("4bf92f3577b34da6a3ce929d0e0e4736", $request["traceId"]);
        $this->assertSame("00f067aa0ba902b7", $request["parentSpanId"]);
        $this->assertSame(["/users/{user}/{tab}", "GET", "200", "1"], $this->attributes($request, "http.route", "http.request.method", "http.response.status_code", "db.query.count"));
        $this->assertSame($request["spanId"], $query["parentSpanId"]);
        $this->assertSame(["sqlite", "select ? as email, ? as other"], $this->attributes($query, "db.system.name", "db.query.text"));
        foreach (["/4711", "secret", "example.com", "header-value", "localhost"] as $private) {
            $this->assertStringNotContainsString($private, $this->deliveries[0]->body);
        }
    }

    public function testTheResourceComesFromTheApplicationsSettings(): void
    {
        $this->get("/none");

        $resource = json_decode($this->deliveries[0]->body, true, flags: JSON_THROW_ON_ERROR)["resourceSpans"][0]["resource"];
        $this->assertSame(
            ["orders-api", "orders@1.4.0", "staging", "0a1b2c3d4e5f", "custd"],
            $this->attributes($resource, "service.name", "service.version", "deployment.environment.name", "vcs.ref.head.revision", "telemetry.sdk.name"),
        );
        $this->assertSame("https://custd.example.test/v1/traces", $this->deliveries[0]->url);
        $this->assertSame("GET unmatched", $this->spans(0)[0]["name"]);
    }

    public function testAnUnsampledRequestIsSentOnlyWhenItFailsOrIsSlow(): void
    {
        $this->random = 0.9;
        Route::get("/fast", static fn (): string => "ok");
        Route::get("/slow", function (): string {
            $this->nowNs += 50_000_000;

            return "ok";
        });
        Route::get("/broken", static fn () => throw new \LogicException("private message"));
        Route::get("/refused", static fn () => abort(403));

        $this->get("/fast")->assertOk();
        $this->get("/refused")->assertForbidden();
        $this->assertCount(0, $this->deliveries);
        $this->get("/slow")->assertOk();
        $this->get("/broken")->assertInternalServerError();

        $this->assertSame(["slow", null], $this->attributes($this->spans(0)[0], "custd.trace.kept", "error.type"));
        $this->assertSame(["error", "LogicException"], $this->attributes($this->spans(1)[0], "custd.trace.kept", "error.type"));
        $this->assertSame(["code" => 2], $this->spans(1)[0]["status"]);
        $this->assertStringNotContainsString("private message", $this->deliveries[1]->body);
    }

    public function testHealthChecksAreNotTraced(): void
    {
        Route::get("/up", static fn (): string => "ok");
        $this->get("/up")->assertOk();
        $this->get("/healthz");

        $this->assertCount(0, $this->deliveries);
    }

    public function testNothingLeaksIntoTheNextRequestOfALongLivedWorker(): void
    {
        Route::get("/queries", static function (): string {
            DB::select("select 1");

            return "ok";
        });
        Route::get("/none", static fn (): string => "ok");
        $this->get("/queries");
        DB::select("select 'between requests'");
        $this->get("/none");

        $this->assertSame(["0"], $this->attributes($this->spans(1)[0], "db.query.count"));
        $this->assertCount(1, $this->spans(1));
        $this->assertNotSame($this->spans(0)[0]["traceId"], $this->spans(1)[0]["traceId"]);
        $this->assertNull($this->app->make(RequestTracer::class)->reportError(new \RuntimeException()));
        // Octane copies the application for each request, and the limit on kept traces must survive that.
        $this->assertSame($this->app->make(RequestTracer::class), (clone $this->app)->make(RequestTracer::class));
    }

    public function testACapturedErrorNamesTheTraceItHappenedIn(): void
    {
        $this->captureErrors();
        Route::get("/broken", static fn () => throw new \LogicException("private"));
        Route::get("/up", static fn () => throw new \LogicException("private"));
        $this->get("/broken");
        $this->get("/up");

        $request = $this->spans(0)[0];
        $this->assertSame(["trace_id" => $request["traceId"], "span_id" => $request["spanId"]], $this->errors[0]["contexts"]["trace"]);
        $this->assertArrayNotHasKey("contexts", $this->errors[1]);
    }

    public function testAHandledErrorThatIsReportedKeepsItsTrace(): void
    {
        $this->random = 0.9;
        $this->captureErrors();
        Route::get("/handled", static function (): string {
            report(new \LogicException("private"));

            return "ok";
        });
        $this->get("/handled")->assertOk();

        $request = $this->spans(0)[0];
        $this->assertSame(["error", null], $this->attributes($request, "custd.trace.kept", "error.type"));
        $this->assertSame(["trace_id" => $request["traceId"], "span_id" => $request["spanId"]], $this->errors[0]["contexts"]["trace"]);
    }

    public function testAnErrorThatIsNotCapturedDoesNotKeepATrace(): void
    {
        $this->random = 0.9;
        ErrorReporter::handles(new Exceptions($this->app->make(ExceptionHandler::class)));
        Route::get("/handled", static function (): string {
            report(new \LogicException("private"));

            return "ok";
        });
        $this->get("/handled")->assertOk();

        $this->assertCount(0, $this->deliveries);
    }

    public function testAQueuedJobIsATraceOfItsOwn(): void
    {
        $this->useDatabaseQueue();
        $this->captureErrors();
        TracedJob::dispatch("customer 4711");
        TracedJob::dispatch("customer 4711", hasFailed: true);
        $this->artisan("queue:work", ["--stop-when-empty" => true, "--sleep" => 0]);

        $this->assertCount(2, $this->deliveries);
        [$job, $query] = $this->spans(0);
        $this->assertSame([TracedJob::class, 5], [$job["name"], $job["kind"]]);
        $this->assertArrayNotHasKey("status", $job);
        $this->assertSame(["select ? as job"], $this->attributes($query, "db.query.text"));
        $failed = $this->spans(1)[0];
        $this->assertSame(["code" => 2], $failed["status"]);
        $this->assertSame(["DomainException"], $this->attributes($failed, "error.type"));
        // The worker reports the exception after the job has ended.
        $this->assertSame(["trace_id" => $failed["traceId"], "span_id" => $failed["spanId"]], $this->errors[0]["contexts"]["trace"]);
        $this->assertStringNotContainsString("customer 4711", $this->deliveries[0]->body . $this->deliveries[1]->body);
    }

    #[DataProvider("jobEndings")]
    public function testOnlyAJobThatWentWrongIsAFailure(string $ending, int $tries, ?string $errorType): void
    {
        $this->random = 0.9;
        $this->useDatabaseQueue();
        $this->app->make(ExceptionHandler::class)->dontReport(\OutOfBoundsException::class);
        EndingJob::dispatch($ending);
        $this->artisan("queue:work", ["--once" => true, "--tries" => $tries]);

        $this->assertCount($errorType === null ? 0 : 1, $this->deliveries);
        if ($errorType !== null) {
            $job = $this->spans(0)[0];
            $this->assertSame(["code" => 2], $job["status"]);
            $this->assertSame(["error", $errorType], $this->attributes($job, "custd.trace.kept", "error.type"));
        }
    }

    /** @return iterable<string, array{string, int, ?string}> */
    public static function jobEndings(): iterable
    {
        yield "an exception that is never reported" => ["expected", 3, null];
        yield "an exception that is never reported, on the last try" => ["expected", 1, null];
        yield "an exception that the application does not report" => ["ignored", 3, null];
        yield "released to try again" => ["release", 3, null];
        yield "an error, with tries left" => ["error", 3, "DomainException"];
        yield "failed by the job itself" => ["fail", 3, "LengthException"];
        yield "failed by the job itself with an exception that is never reported" => ["fail expected", 3, ExpectedWait::class];
    }

    public function testASampledJobThatOnlyWaitsHasNoError(): void
    {
        $this->useDatabaseQueue();
        EndingJob::dispatch("expected");
        $this->artisan("queue:work", ["--once" => true, "--tries" => 3]);

        $job = $this->spans(0)[0];
        $this->assertArrayNotHasKey("status", $job);
        $this->assertSame([null], $this->attributes($job, "error.type"));
    }

    public function testAskingWhetherAnErrorIsExpectedDoesNotUseUpTheApplicationsReportLimit(): void
    {
        $this->useDatabaseQueue();
        $asked = 0;
        $this->app->make(ExceptionHandler::class)->throttleUsing(static function (\DomainException $error) use (&$asked): Lottery {
            $asked++;

            return Lottery::odds(0, 1);
        });
        EndingJob::dispatch("error");
        $this->artisan("queue:work", ["--once" => true, "--tries" => 3]);

        $this->assertSame(1, $asked);
        $this->assertSame(["code" => 2], $this->spans(0)[0]["status"]);
    }

    public function testAnExceptionThatIsNotReportedCountsForARequestOnlyWhenTheAnswerIsAServerError(): void
    {
        $this->random = 0.9;
        Route::get("/refused", static fn () => throw new ExpectedAnswer(409));
        Route::get("/unavailable", static fn () => throw new ExpectedAnswer(503));
        $this->get("/refused")->assertConflict();
        $this->assertCount(0, $this->deliveries);
        $this->get("/unavailable")->assertServiceUnavailable();

        $this->assertSame(["error", ExpectedAnswer::class], $this->attributes($this->spans(0)[0], "custd.trace.kept", "error.type"));
    }

    public function testAJobThatNeverSaidItEndedDoesNotStopTheNextOne(): void
    {
        $this->useDatabaseQueue();
        // Laravel cannot store the failed job, so it does not say that the job ended.
        $this->app["config"]->set("queue.failed.driver", "database");
        TracedJob::dispatch("x", hasFailed: true);
        TracedJob::dispatch("x");
        $this->artisan("queue:work", ["--stop-when-empty" => true, "--sleep" => 0]);

        $this->assertCount(1, $this->deliveries);
        $texts = array_map(fn (array $span): mixed => $this->attributes($span, "db.query.text")[0], $this->spans(0));
        $this->assertSame(["select ? as job"], array_values(array_filter($texts, static fn (?string $text): bool => str_starts_with((string) $text, "select ?"))));
    }

    public function testAJobInsideARequestIsAPartOfIt(): void
    {
        $this->app["config"]->set("queue.default", "sync");
        Route::get("/dispatch", static function (): string {
            TracedJob::dispatch("x");
            DB::select("select 1");

            return "ok";
        });
        $this->get("/dispatch")->assertOk();

        $this->assertCount(1, $this->deliveries);
        $this->assertSame(["GET /dispatch", "sqlite", "sqlite"], array_column($this->spans(0), "name"));
    }

    public function testABrokenTracerNeverReachesTheApplication(): void
    {
        $this->app->extend(Client::class, static fn (): Client => new Client(
            new Config("site_tk_" . str_repeat("a", 48), "api", newId: static fn (int $bytes): string => throw new \RuntimeException("no random source")),
        ));
        $this->app->instance(RequestTracer::class, new RequestTracer($this->app->make(Client::class)));
        Route::get("/", static fn (): Response => new Response((string) count(DB::select("select 1"))));

        $this->get("/")->assertOk()->assertSee("1");
    }

    /** @param \Illuminate\Foundation\Application $app */
    protected function defineEnvironment($app): void
    {
        $app["config"]->set([
            "database.default" => "testing",
            "database.connections.testing" => ["driver" => "sqlite", "database" => ":memory:"],
            "custd.base_url" => "https://custd.example.test",
            "custd.errors" => ["environment" => "staging", "release" => "orders@1.4.0", "commit" => "0a1b2c3d4e5f"],
            "custd.traces" => ["key" => "site_tk_" . str_repeat("a", 48), "service_name" => "orders-api", "slow_ms" => "50"],
        ]);
        // The application's own settings, with a transport, a clock and a random choice that the test controls.
        $app->extend(Client::class, function (Client $client): Client {
            $config = (new \ReflectionProperty($client, "config"))->getValue($client);

            return new Client(
                new Config($config->key, $config->serviceName, "https://custd.example.test", $config->environment, $config->release, $config->commit, $config->sample, $config->slowMs, fn (): int => $this->nowNs, fn (): float => $this->random),
                function (Delivery $delivery): int {
                    $this->deliveries[] = $delivery;

                    return 202;
                },
            );
        });
    }

    /**
     * @param \Illuminate\Foundation\Application $app
     * @return array<int, class-string>
     */
    protected function getPackageProviders($app): array
    {
        return [CustdServiceProvider::class];
    }

    private function captureErrors(): void
    {
        $this->app->scoped(ErrorReporter::class, fn (): ErrorReporter => new ErrorReporter(
            new ErrorConfig("https://custd.example.test", "site_pk_" . str_repeat("a", 48), "testing"),
            function (DeliveryRequest $request): int {
                $this->errors[] = json_decode(explode("\n", $request->body)[2], true, flags: JSON_THROW_ON_ERROR);

                return 200;
            },
            $this->app->make(RequestTracer::class),
        ));
        ErrorReporter::handles(new Exceptions($this->app->make(ExceptionHandler::class)));
    }

    private function useDatabaseQueue(): void
    {
        $this->app["config"]->set("queue.default", "database");
        $this->app["config"]->set("queue.connections.database.connection", "testing");
        $this->app["config"]->set("queue.failed.driver", "null");
        Schema::create("jobs", static function (Blueprint $table): void {
            $table->id();
            $table->string("queue");
            $table->text("payload");
            $table->integer("attempts");
            $table->integer("reserved_at")->nullable();
            $table->integer("available_at");
            $table->integer("created_at");
        });
    }

    /** @return list<array<string, mixed>> */
    private function spans(int $delivery): array
    {
        return json_decode($this->deliveries[$delivery]->body, true, flags: JSON_THROW_ON_ERROR)["resourceSpans"][0]["scopeSpans"][0]["spans"];
    }

    /**
     * @param array<string, mixed> $holder A span or a resource.
     * @return list<mixed> the values of $keys, null for one that is absent
     */
    private function attributes(array $holder, string ...$keys): array
    {
        $values = array_column($holder["attributes"], "value", "key");

        return array_map(static fn (string $key): mixed => array_values($values[$key] ?? [null])[0], array_values($keys));
    }
}

final class TracedJob implements ShouldQueue
{
    use Dispatchable;
    use Queueable;

    public int $tries = 1;

    public function __construct(private readonly string $customer, private readonly bool $hasFailed = false)
    {
    }

    /** Applications put data in this name. */
    public function displayName(): string
    {
        return "Traced job for {$this->customer}";
    }

    public function handle(): void
    {
        DB::select("select 7 as job");
        if ($this->hasFailed) {
            throw new \DomainException("private");
        }
    }
}

final class ExpectedWait extends \RuntimeException implements ShouldntReport
{
}

final class ExpectedAnswer extends HttpException implements ShouldntReport
{
}

final class EndingJob implements ShouldQueue
{
    use Dispatchable;
    use InteractsWithQueue;
    use Queueable;

    public function __construct(private readonly string $ending)
    {
    }

    public function handle(): void
    {
        match ($this->ending) {
            "expected" => throw new ExpectedWait(),
            "ignored" => throw new \OutOfBoundsException(),
            "error" => throw new \DomainException(),
            "release" => $this->release(10),
            "fail" => $this->fail(new \LengthException()),
            "fail expected" => $this->fail(new ExpectedWait()),
        };
    }
}
