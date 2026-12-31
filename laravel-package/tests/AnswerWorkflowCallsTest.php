<?php

declare(strict_types=1);

namespace HaakCo\LaravelCustd\Tests;

use HaakCo\Custd\CustdSignature;
use HaakCo\Custd\Workflows\Handler;
use HaakCo\Custd\Workflows\MemoryResultStore;
use HaakCo\Custd\Workflows\StepAnswer;
use HaakCo\Custd\Workflows\StepCall;
use HaakCo\LaravelCustd\AnswerWorkflowCalls;
use HaakCo\LaravelCustd\CustdServiceProvider;
use Illuminate\Support\Facades\Route;
use Illuminate\Testing\TestResponse;
use Orchestra\Testbench\TestCase;

/** The route hands the raw body and both signature headers to the SDK's handler, and sends its answer. */
final class AnswerWorkflowCallsTest extends TestCase
{
    private const BODY = '{"type":"step","repeatKey":"run-1:1","attempt":1,"nextSteps":["end"],"runUuid":"run-1","workflowKey":"backup",'
        . '"workflowVersion":1,"stepKey":"copy","input":{"site":"Café"}}';

    protected function setUp(): void
    {
        parent::setUp();
        $this->app->bind(Handler::class, static fn (): Handler => new Handler(
            "wfsec_current",
            results: new MemoryResultStore(),
            step: static fn (StepCall $call): StepAnswer => new StepAnswer(output: $call->input),
        ));
        Route::middleware("api")->post("/custd/workflows", AnswerWorkflowCalls::class);
    }

    public function testAnswersASignedStepCall(): void
    {
        $this->send(CustdSignature::WORKFLOW_HEADER, "wfsec_current")
            ->assertOk()
            ->assertHeader("Content-Type", "application/json")
            ->assertExactJson(["output" => ["site" => "Café"]]);
    }

    public function testReadsTheSignatureOfTheOldSecret(): void
    {
        $this->send(CustdSignature::WORKFLOW_PREVIOUS_HEADER, "wfsec_current")->assertOk();
    }

    public function testRefusesAnotherSecret(): void
    {
        $this->send(CustdSignature::WORKFLOW_HEADER, "wfsec_other")->assertUnauthorized()->assertJson(["error" => "invalid_signature"]);
    }

    public function testRefusesBodiesOverOneMegabyteWithoutReadingTheWholeStream(): void
    {
        $oversized = str_repeat("a", 1024 * 1024 + 4096);
        $this->call("POST", "/custd/workflows", content: $oversized, server: [
            "CONTENT_TYPE" => "application/json",
        ])
            ->assertStatus(413)
            ->assertJson(["error" => "body_too_large"]);

        // Direct invocation with a 2 MiB stream proves the controller stops at 1 MiB + 1 byte.
        $stream = fopen("php://temp", "r+");
        self::assertIsResource($stream);
        fwrite($stream, str_repeat("b", 2 * 1024 * 1024));
        rewind($stream);
        $request = \Illuminate\Http\Request::create("/custd/workflows", "POST", content: $stream);
        $response = $this->app->make(AnswerWorkflowCalls::class)($request);
        self::assertSame(413, $response->getStatusCode());
        self::assertSame("body_too_large", json_decode((string) $response->getContent(), true, flags: JSON_THROW_ON_ERROR)["error"]);
        self::assertLessThanOrEqual(1024 * 1024 + 1, ftell($stream));
        fclose($stream);
    }

    private function send(string $header, string $secret): TestResponse
    {
        $signedAt = time();
        $signature = "t={$signedAt},v1=" . hash_hmac("sha256", $signedAt . "." . self::BODY, $secret);

        return $this->call("POST", "/custd/workflows", content: self::BODY, server: [
            "HTTP_" . strtoupper(str_replace("-", "_", $header)) => $signature,
            "CONTENT_TYPE" => "application/json",
        ]);
    }

    /** @return list<class-string> */
    protected function getPackageProviders($app): array
    {
        return [CustdServiceProvider::class];
    }
}
