<?php

declare(strict_types=1);

namespace HaakCo\Custd\Workflows;

use HaakCo\Custd\CustdSignature;
use HaakCo\Custd\Fields;
use HaakCo\Custd\Reviews\ReviewDecisionCall;

/**
 * Answers the calls Custd makes to your app for its durable workflows and app reviews. It checks the signature, answers
 * the test call that proves the address is yours, and answers a repeated call from the saved result.
 *
 * A step can still run twice when your app stops after the work and before the result is saved, or when an earlier
 * attempt is still busy. Make the work itself safe to repeat, or use $repeatKey as its idempotency key.
 */
final readonly class Handler
{
    private const MAX_BODY_BYTES = 1024 * 1024;

    /**
     * @param string $secret The environment's workflow signing secret.
     * @param ResultStore|null $results Required with $step.
     * @param (\Closure(StepCall): StepAnswer)|null $step Does the work of one call within 30 seconds. Use $workflowKey
     *     and $stepKey to choose what to do.
     * @param (\Closure(ReviewDecisionCall): void)|null $decision Takes a decision about one of your app's reviews. The
     *     same one can come again, so make it safe to repeat. Custd tries again after an exception.
     * @param string|null $previousSecret The secret before it. Set it only while you replace one.
     * @param (\Closure(\Throwable): void)|null $onError Hears why your step, your decision function or the result store
     *     failed. Custd is told only that it failed.
     */
    public function __construct(
        #[\SensitiveParameter] private string $secret,
        private ?ResultStore $results = null,
        private ?\Closure $step = null,
        private ?\Closure $decision = null,
        #[\SensitiveParameter] private ?string $previousSecret = null,
        private ?\Closure $onError = null,
    ) {
        if ($secret === '' || ($step === null && $decision === null)) {
            throw new \InvalidArgumentException('custd: a workflow handler needs the signing secret, and a step or a decision function');
        }
        if ($step !== null && $results === null) {
            throw new \InvalidArgumentException('custd: a workflow handler with a step needs a result store');
        }
    }

    /**
     * Keeps the secrets out of var_dump() and print_r().
     *
     * @return array<string, mixed>
     */
    public function __debugInfo(): array
    {
        return ['secret' => '<redacted>', 'previousSecret' => '<redacted>'];
    }

    /** Answers one call. A failure is a response with {"error", "message"}, never an exception. */
    public function handle(CallRequest $request): CallResponse
    {
        try {
            return new CallResponse(200, $this->answer($request));
        } catch (\Throwable $error) {
            return $this->failure($error);
        }
    }

    private function failure(\Throwable $error): CallResponse
    {
        if ($error instanceof RefusalException) {
            return new CallResponse(422, CallResponse::json(['reason' => $error->reason]));
        }
        $failure = $error instanceof CallException ? $error : new CallException(500, 'step_failed', 'The step failed.');
        if ($failure->status === 500 && $this->onError !== null) {
            try {
                ($this->onError)($error);
            } catch (\Throwable) {
            }
        }

        return new CallResponse($failure->status, CallResponse::json(['error' => $failure->errorCode, 'message' => $failure->getMessage()]));
    }

    private function answer(CallRequest $request): string
    {
        if (strlen($request->body) > self::MAX_BODY_BYTES) {
            throw new CallException(413, 'body_too_large', 'The request is too large.');
        }
        if (!CustdSignature::verify(
            $this->secret,
            $request->signature,
            $request->body,
            previousSecret: $this->previousSecret,
            previousHeader: $request->previousSignature,
        )) {
            throw new CallException(401, 'invalid_signature', 'The signature is not valid.');
        }
        $call = self::parse($request->body);

        return match ($call->type ?? null) {
            'test' => $this->prove($call->challenge ?? null),
            'step' => $this->once(self::typed($call, StepCall::fromPayload(...))),
            'review_decision' => $this->decide(self::typed($call, ReviewDecisionCall::fromPayload(...))),
            default => throw CallException::invalidRequest(),
        };
    }

    private function prove(mixed $challenge): string
    {
        if (!is_string($challenge) || $challenge === '') {
            throw CallException::invalidRequest();
        }

        return CallResponse::json(['proof' => hash_hmac('sha256', $challenge, $this->secret)]);
    }

    /** Answers from the saved result, or runs the step and saves its answer first. */
    private function once(StepCall $call): string
    {
        if ($this->step === null || $this->results === null) {
            throw CallException::notHandled();
        }
        try {
            $saved = $this->results->find($call->repeatKey);
        } catch (\Throwable $error) {
            throw CallException::storeFailed($error);
        }
        if ($saved !== null) {
            return $saved;
        }
        $answer = ($this->step)($call)->encode($call->nextSteps);
        try {
            $this->results->save($call->repeatKey, $answer);
        } catch (\Throwable $error) {
            throw CallException::storeFailed($error);
        }

        return $answer;
    }

    private function decide(ReviewDecisionCall $call): string
    {
        if ($this->decision === null) {
            throw CallException::notHandled();
        }
        try {
            ($this->decision)($call);
        } catch (\Throwable $error) {
            throw new CallException(500, 'decision_failed', 'The app did not take the decision.', $error);
        }

        return '{}';
    }

    private static function parse(string $body): \stdClass
    {
        try {
            return Fields::jsonObject(json_decode($body, false, 512, JSON_THROW_ON_ERROR), 'workflow call');
        } catch (\Throwable $error) {
            throw CallException::invalidRequest($error);
        }
    }

    /**
     * @template T of StepCall|ReviewDecisionCall
     * @param callable(\stdClass): T $from
     * @return T
     */
    private static function typed(\stdClass $call, callable $from): StepCall|ReviewDecisionCall
    {
        try {
            $typed = $from($call);
        } catch (\Throwable $error) {
            throw CallException::invalidRequest($error);
        }

        return $typed->repeatKey === '' ? throw CallException::invalidRequest() : $typed;
    }
}
