<?php

declare(strict_types=1);

namespace HaakCo\LaravelCustd\Tests;

use HaakCo\Custd\ErrorTracking\CaptureOutcome;
use HaakCo\Custd\ErrorTracking\Config;
use HaakCo\Custd\ErrorTracking\DeliveryRequest;
use HaakCo\LaravelCustd\CustdServiceProvider;
use HaakCo\LaravelCustd\ErrorReporter;
use Illuminate\Contracts\Debug\ExceptionHandler;
use Illuminate\Foundation\Configuration\Exceptions;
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

    /**
     * @param \Illuminate\Foundation\Application $app
     * @return array<int, class-string>
     */
    protected function getPackageProviders($app): array
    {
        return [CustdServiceProvider::class];
    }
}
