<?php

declare(strict_types=1);

namespace HaakCo\LaravelCustd\Tests;

use HaakCo\Custd\ErrorTracking\CaptureOutcome;
use HaakCo\Custd\ErrorTracking\Config;
use HaakCo\Custd\ErrorTracking\DeliveryRequest;
use HaakCo\LaravelCustd\CustdServiceProvider;
use HaakCo\LaravelCustd\ErrorReporter;
use HaakCo\LaravelCustd\Jobs\ResendErrorReport;
use Illuminate\Contracts\Debug\ExceptionHandler;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Support\Facades\Queue;
use Orchestra\Testbench\TestCase;

final class ErrorReporterTest extends TestCase
{
    public function testErrorTrackingIsOffWithoutAWriteKey(): void
    {
        $reporter = $this->app->make(ErrorReporter::class);

        $this->assertSame(CaptureOutcome::Unavailable, $reporter->report(new \RuntimeException("private"))->outcome);
    }

    public function testAReportedExceptionIsSentOnceWithoutItsMessage(): void
    {
        $bodies = [];
        $reporter = new ErrorReporter(
            new Config("https://custd.example.test", "site_pk_" . str_repeat("a", 48), "testing", "app@1.2.3"),
            static function (DeliveryRequest $request) use (&$bodies): int {
                $bodies[] = $request->body;

                return 200;
            },
        );
        $this->app->scoped(ErrorReporter::class, static fn (): ErrorReporter => $reporter);
        $handler = $this->app->make(ExceptionHandler::class);
        ErrorReporter::handles(new Exceptions($handler));

        $handler->report(new \RuntimeException("password=do-not-send"));

        $this->assertCount(1, $bodies);
        $event = json_decode(explode("\n", $bodies[0])[2], true, flags: JSON_THROW_ON_ERROR);
        $this->assertSame("RuntimeException", $event["exception"]["values"][0]["type"]);
        $this->assertFalse($event["exception"]["values"][0]["mechanism"]["handled"]);
        $this->assertSame("testing", $event["environment"]);
        $this->assertSame("app@1.2.3", $event["release"]);
        $this->assertStringNotContainsString("do-not-send", $bodies[0]);
    }

    public function testAnUnavailableReporterNeverHidesTheReportedException(): void
    {
        $this->app->scoped(ErrorReporter::class, static fn (): ErrorReporter => throw new \LogicException("not registered"));
        $handler = $this->app->make(ExceptionHandler::class);
        ErrorReporter::handles(new Exceptions($handler));

        $handler->report(new \RuntimeException("the real failure"));

        $this->addToAssertionCount(1);
    }

    public function testAReportThatCustdCouldNotTakeIsSentAgainThroughTheQueue(): void
    {
        Queue::fake();
        $bodies = [];
        $reporter = $this->reporterWithQueue("database", static function (DeliveryRequest $request) use (&$bodies): int {
            $bodies[] = $request->body;

            return count($bodies) < 3 ? 503 : 200;
        });

        $reporter->report(new \RuntimeException("private"));
        for ($jobs = 0; $jobs < Queue::pushed(ResendErrorReport::class)->count(); $jobs++) {
            $job = Queue::pushed(ResendErrorReport::class)[$jobs];
            $this->assertGreaterThanOrEqual(2, $job->delay);
            $this->assertStringNotContainsString("site_pk_", serialize($job));
            $job->handle($reporter);
        }

        $this->assertSame(2, $jobs);
        $this->assertCount(3, $bodies);
        $this->assertCount(1, array_unique($bodies));
    }

    public function testAnOutageAddsABoundedNumberOfJobs(): void
    {
        Queue::fake();
        $reporter = $this->reporterWithQueue("database", static fn (): int => 503);
        for ($error = 0; $error < 15; $error++) {
            $reporter->report(new \RuntimeException());
        }

        Queue::assertPushed(ResendErrorReport::class, 10);
    }

    public function testNothingIsSentAgainInsideTheRequest(): void
    {
        $tries = 0;
        $transport = static function () use (&$tries): int {
            $tries++;

            return 503;
        };
        $this->reporterWithQueue("sync", $transport)->report(new \RuntimeException());
        $this->reporterWithQueue("database", $transport, isOn: false)->report(new \RuntimeException());

        $this->assertSame(2, $tries);
    }

    public function testAQueueThatIsDownDoesNotReachTheApplication(): void
    {
        $reporter = new ErrorReporter(
            new Config("https://custd.example.test", "site_pk_" . str_repeat("a", 48), "testing"),
            static fn (): int => 503,
            queue: static fn () => throw new \RuntimeException("the queue is down"),
        );

        $this->assertSame(503, $reporter->report(new \RuntimeException())->status);
    }

    public function testTheCeilingRestartsForEachRequestOrJob(): void
    {
        $this->app["config"]->set("custd.base_url", "https://custd.example.test");
        $this->app["config"]->set("custd.errors.write_key", "site_pk_" . str_repeat("a", 48));
        $this->app["config"]->set("custd.errors.environment", "testing");

        $first = $this->app->make(ErrorReporter::class);
        $this->assertSame($first, $this->app->make(ErrorReporter::class));
        $this->app->forgetScopedInstances();

        $this->assertNotSame($first, $this->app->make(ErrorReporter::class));
    }

    public function testTheApplicationsConfigurationGivesTheCommitAndRepositoryPath(): void
    {
        $this->app["config"]->set("custd.errors.commit", str_repeat("0a1b", 10));
        $this->app["config"]->set("custd.errors.repo_path", "api");
        $this->assertSame(base_path(), $this->app["config"]->get("custd.errors.repo_root"));
        $event = $this->reportFrom(base_path("app/Orders.php"));

        $frames = $event["exception"]["values"][0]["stacktrace"]["frames"];
        $this->assertSame("api/app/Orders.php", $frames[array_key_last($frames)]["filename"]);
        $this->assertTrue($frames[array_key_last($frames)]["in_app"]);
        $this->assertSame(self::class . "->" . __FUNCTION__, $frames[array_key_last($frames) - 1]["function"]);
        $this->assertSame(["commit" => str_repeat("0a1b", 10)], $event["tags"]);
    }

    public function testAMalformedBuildVariableNeverTurnsErrorTrackingOff(): void
    {
        $this->app["config"]->set("custd.errors.commit", "main");
        $this->app["config"]->set("custd.errors.repo_path", "../api");
        $event = $this->reportFrom(base_path("app/Orders.php"));

        $frames = $event["exception"]["values"][0]["stacktrace"]["frames"];
        $this->assertSame("app/Orders.php", $frames[array_key_last($frames)]["filename"]);
        $this->assertArrayNotHasKey("tags", $event);
    }

    /** @return array<string, mixed> The event sent for an error raised in $file. */
    private function reportFrom(string $file): array
    {
        $this->app["config"]->set("custd.base_url", "https://custd.example.test");
        $this->app["config"]->set("custd.errors.write_key", "site_pk_" . str_repeat("a", 48));
        $body = "";
        $reporter = ErrorReporter::fromConfig(
            $this->app["config"]->get("custd"),
            static function (DeliveryRequest $request) use (&$body): int {
                $body = $request->body;

                return 200;
            },
        );
        $this->assertSame(CaptureOutcome::Accepted, $reporter->report(new \ErrorException("", 0, E_ERROR, $file, 5))->outcome);

        return json_decode(explode("\n", $body)[2], true, flags: JSON_THROW_ON_ERROR);
    }

    /**
     * @param \Illuminate\Foundation\Application $app
     * @return array<int, class-string>
     */
    protected function getPackageProviders($app): array
    {
        return [CustdServiceProvider::class];
    }

    /** The reporter with the queue that the service provider gives it, and a transport of the test. */
    private function reporterWithQueue(string $connection, \Closure $transport, bool $isOn = true): ErrorReporter
    {
        $this->app["config"]->set("queue.default", $connection);
        $this->app["config"]->set("custd.errors.resend", $isOn);
        $queue = (new \ReflectionMethod(CustdServiceProvider::class, "errorQueue"))->invoke(new CustdServiceProvider($this->app));

        return new ErrorReporter(
            new Config("https://custd.example.test", "site_pk_" . str_repeat("a", 48), "testing"),
            $transport,
            queue: $queue,
        );
    }
}
