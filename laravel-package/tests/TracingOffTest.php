<?php

declare(strict_types=1);

namespace HaakCo\LaravelCustd\Tests;

use HaakCo\LaravelCustd\CustdServiceProvider;
use HaakCo\LaravelCustd\RequestTracer;
use HaakCo\LaravelCustd\TraceRequests;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Log\Events\MessageLogged;
use Orchestra\Testbench\Attributes\DefineEnvironment;
use Orchestra\Testbench\TestCase;

final class TracingOffTest extends TestCase
{
    /** @var list<string> */
    private array $warnings = [];

    public function testNothingIsBuiltWithoutAKey(): void
    {
        $this->assertTracingIsOff();
        $this->assertSame([], $this->warnings);
    }

    #[DefineEnvironment("useMalformedKey")]
    public function testAMalformedKeyTurnsTracingOffAndNotTheApplication(): void
    {
        $this->assertTracingIsOff();
        $this->assertSame(["custd: tracing is off, because the trace key or the server URL is not valid"], $this->warnings);
    }

    /** @param \Illuminate\Foundation\Application $app */
    protected function useMalformedKey($app): void
    {
        $app["config"]->set("custd.traces", ["key" => "site_pk_" . str_repeat("a", 48)]);
        $app["events"]->listen(MessageLogged::class, function (MessageLogged $logged): void {
            $this->warnings[] = $logged->message;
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

    private function assertTracingIsOff(): void
    {
        $this->assertFalse($this->app->bound(RequestTracer::class));
        $this->assertFalse($this->app->make(Kernel::class)->hasMiddleware(TraceRequests::class));
    }
}
