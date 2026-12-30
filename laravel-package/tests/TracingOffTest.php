<?php

declare(strict_types=1);

namespace HaakCo\LaravelCustd\Tests;

use HaakCo\LaravelCustd\CustdServiceProvider;
use HaakCo\LaravelCustd\RequestTracer;
use HaakCo\LaravelCustd\TraceRequests;
use Illuminate\Contracts\Http\Kernel;
use Orchestra\Testbench\Attributes\DefineEnvironment;
use Orchestra\Testbench\TestCase;

final class TracingOffTest extends TestCase
{
    public function testNothingIsBuiltWithoutAKey(): void
    {
        $this->assertTracingIsOff();
    }

    #[DefineEnvironment("useMalformedKey")]
    public function testAMalformedKeyTurnsTracingOffAndNotTheApplication(): void
    {
        $this->assertTracingIsOff();
    }

    /** @param \Illuminate\Foundation\Application $app */
    protected function useMalformedKey($app): void
    {
        $app["config"]->set("custd.traces", ["key" => "site_pk_" . str_repeat("a", 48)]);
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
