<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\CustdSignature;
use HaakCo\Custd\Reviews\ReviewDecisionCall;
use HaakCo\Custd\Workflows\CallRequest;
use HaakCo\Custd\Workflows\Handler;
use HaakCo\Custd\Workflows\MemoryResultStore;
use HaakCo\Custd\Workflows\RefusalException;
use HaakCo\Custd\Workflows\ResultStore;
use HaakCo\Custd\Workflows\StepAnswer;
use HaakCo\Custd\Workflows\StepCall;
use HaakCo\Custd\Workflows\StepProgress;
use HaakCo\Custd\Workflows\StepRepeat;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/** Every case of contract-fixtures/workflow-handler.json, which all SDKs share. */
final class WorkflowHandlerTest extends TestCase
{
    private \stdClass $call;

    private int $stepRuns = 0;

    private int $decisionRuns = 0;

    private StepCall|ReviewDecisionCall|null $received = null;

    /** @var list<\Throwable> */
    private array $errors = [];

    private static function fixture(): \stdClass
    {
        $json = (string) file_get_contents(__DIR__ . '/../../contract-fixtures/workflow-handler.json');
        $fixture = json_decode($json, flags: JSON_THROW_ON_ERROR);
        self::assertInstanceOf(\stdClass::class, $fixture);

        return $fixture;
    }

    /** @return iterable<string, array{\stdClass}> */
    public static function cases(): iterable
    {
        foreach (self::fixture()->cases as $case) {
            yield $case->name => [$case];
        }
    }

    public function testHeaderNames(): void
    {
        $headers = self::fixture()->headers;
        self::assertSame($headers->signature, CustdSignature::WORKFLOW_HEADER);
        self::assertSame($headers->previousSignature, CustdSignature::WORKFLOW_PREVIOUS_HEADER);
    }

    #[DataProvider('cases')]
    public function testSharedCase(\stdClass $case): void
    {
        $fixture = self::fixture();
        $without = $case->without ?? null;
        $handler = new Handler(
            $fixture->secret,
            results: $this->store(),
            step: $without === 'step' ? null : $this->step(...),
            decision: $without === 'decision' ? null : $this->decision(...),
            previousSecret: isset($case->previousSecret) ? $fixture->previousSecret : null,
            onError: function (\Throwable $error): void {
                $this->errors[] = $error;
            },
        );
        foreach ($case->calls as $call) {
            $this->call = $call;
            $this->errors = [];
            $this->checkCall($handler, $fixture);
        }
    }

    public function testNeedsItsParts(): void
    {
        $step = static fn (): StepAnswer => new StepAnswer();
        foreach ([['s', null], ['s', $step], ['', $step]] as [$secret, $function]) {
            try {
                new Handler($secret, step: $function);
                self::fail('a handler was built without its parts');
            } catch (\InvalidArgumentException $error) {
                self::assertStringStartsWith('custd: a workflow handler', $error->getMessage());
            }
        }
    }

    public function testDebugOutputHidesTheSecrets(): void
    {
        $handler = new Handler('wfsec_a', decision: static function (): void {
        }, previousSecret: 'wfsec_b');
        self::assertStringNotContainsString('wfsec_', print_r($handler, true));
    }

    public function testThrowingOnErrorNeverEscapesHandle(): void
    {
        $fixture = self::fixture();
        $handler = new Handler(
            $fixture->secret,
            results: new MemoryResultStore(),
            step: static function (): never {
                throw new \RuntimeException('step exploded');
            },
            onError: static function (): never {
                throw new \RuntimeException('logger exploded');
            },
        );
        $body = '{"type":"step","repeatKey":"run-1:1","attempt":1,"nextSteps":["end"],"runUuid":"run-1","workflowKey":"wf","workflowVersion":1,"stepKey":"s1","input":{}}';
        $response = $handler->handle(new CallRequest(
            self::sign((object) ['secret' => 'current'], $body, $fixture),
            $body,
        ));
        self::assertSame(500, $response->status);
        self::assertSame('step_failed', json_decode($response->body, true, flags: JSON_THROW_ON_ERROR)['error']);
    }

    private function checkCall(Handler $handler, \stdClass $fixture): void
    {
        $body = $this->call->body ?? str_repeat(' ', $this->call->bodyBytes ?? 0);
        $current = (object) ['secret' => 'current'];
        $response = $handler->handle(new CallRequest(
            self::sign(property_exists($this->call, 'signature') ? $this->call->signature : $current, $body, $fixture),
            $body,
            self::sign($this->call->previousSignature ?? null, $body, $fixture),
        ));
        $expected = $this->call->response;
        self::assertSame(
            [$expected->status, $this->call->stepRuns, $this->call->decisionRuns ?? 0],
            [$response->status, $this->stepRuns, $this->decisionRuns],
        );
        if (isset($expected->body)) {
            self::assertJsonStringEqualsJsonString(json_encode($expected->body, JSON_THROW_ON_ERROR), $response->body);
        }
        if (isset($expected->error)) {
            $problem = json_decode($response->body, true, flags: JSON_THROW_ON_ERROR);
            self::assertSame($expected->error, $problem['error']);
            self::assertSame($expected->message ?? $problem['message'], $problem['message']);
        }
        self::assertCount($expected->status === 500 ? 1 : 0, $this->errors);
        $hidden = $this->call->step->fail ?? $this->call->decisionFails ?? null;
        if ($hidden !== null) {
            self::assertStringNotContainsString($hidden, $response->body);
        }
        if (isset($this->call->received)) {
            $this->checkReceived($this->call->received);
        }
    }

    private function checkReceived(\stdClass $expected): void
    {
        $received = json_decode(json_encode($this->received, JSON_THROW_ON_ERROR), true, flags: JSON_THROW_ON_ERROR);
        $present = static fn (array $values): array => array_filter($values, static fn (mixed $value): bool => $value !== null);
        if (isset($received['decision'])) {
            $received['decision'] = $present($received['decision']);
        }
        self::assertEquals(json_decode(json_encode($expected, JSON_THROW_ON_ERROR), true), $present($received));
    }

    private static function sign(?\stdClass $by, string $body, \stdClass $fixture): ?string
    {
        if ($by === null) {
            return null;
        }
        $secret = ['current' => $fixture->secret, 'previous' => $fixture->previousSecret][$by->secret] ?? $by->secret;
        $signedAt = time() - ($by->ageSeconds ?? 0);

        return "t={$signedAt},v1=" . hash_hmac('sha256', $signedAt . '.' . ($by->body ?? $body), $secret);
    }

    private function store(): ResultStore
    {
        return new class (new MemoryResultStore(), fn (): ?string => $this->call->store ?? null) implements ResultStore {
            /** @param \Closure(): ?string $problem */
            public function __construct(private readonly ResultStore $results, private readonly \Closure $problem)
            {
            }

            public function find(string $repeatKey): ?string
            {
                return ($this->problem)() === 'cannot_read' ? throw new \RuntimeException('database is down') : $this->results->find($repeatKey);
            }

            public function save(string $repeatKey, string $answer): void
            {
                ($this->problem)() === 'cannot_save' ? throw new \RuntimeException('database is down') : $this->results->save($repeatKey, $answer);
            }
        };
    }

    private function step(StepCall $call): StepAnswer
    {
        $this->stepRuns++;
        $this->received = $call;
        $step = $this->call->step ?? new \stdClass();
        if (isset($step->refuse)) {
            throw new RefusalException($step->refuse);
        }
        if (isset($step->fail)) {
            throw new \RuntimeException($step->fail);
        }
        $answer = $step->answer ?? new \stdClass();
        $progress = $answer->progress ?? null;
        $progressMessage = isset($step->progressMessageLength)
            ? str_repeat('a', $step->progressMessageLength)
            : ($progress->message ?? null);
        $repeat = $answer->repeat ?? null;

        return new StepAnswer(
            isset($step->outputTextLength) ? str_repeat('a', $step->outputTextLength) : $answer->output ?? null,
            $answer->next ?? null,
            ($progress === null && $progressMessage === null)
                ? null
                : new StepProgress($progress->done ?? 0, $progress->total ?? null, $progressMessage),
            $repeat === null ? null : new StepRepeat(
                isset($step->positionTextLength) ? str_repeat('a', $step->positionTextLength) : $repeat->position ?? null,
                $repeat->afterSeconds ?? 0,
            ),
        );
    }

    private function decision(ReviewDecisionCall $call): void
    {
        $this->decisionRuns++;
        $this->received = $call;
        if (isset($this->call->decisionFails)) {
            throw new \RuntimeException($this->call->decisionFails);
        }
    }
}
