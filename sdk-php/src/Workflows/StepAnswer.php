<?php

declare(strict_types=1);

namespace HaakCo\Custd\Workflows;

/**
 * Says that a step is done, or with $repeat that it must run again. new StepAnswer() finishes a step that has one next
 * step.
 */
final readonly class StepAnswer
{
    private const MAX_OUTPUT_BYTES = 64 * 1024;
    private const MAX_POSITION_BYTES = 4 * 1024;
    private const MAX_ANSWER_BYTES = 96 * 1024;
    private const MAX_AFTER_SECONDS = 24 * 60 * 60;

    /**
     * @param mixed $output Any JSON up to 64 KB. The next step receives it as $previousOutput.
     * @param string|null $next One of the $nextSteps of the call. Required when there are several.
     * @param StepRepeat|null $repeat Asks for this step again. Leave $output and $next out with it.
     */
    public function __construct(
        public mixed $output = null,
        public ?string $next = null,
        public ?StepProgress $progress = null,
        public ?StepRepeat $repeat = null,
    ) {
    }

    /**
     * The answer as JSON. Refuses one Custd would refuse: once saved, every retry would get it again.
     *
     * @internal
     * @param non-empty-list<string> $nextSteps
     */
    public function encode(array $nextSteps): string
    {
        if (min($this->progress->done ?? 0, $this->progress->total ?? 0) < 0) {
            throw CallException::invalidAnswer('progress counts cannot be negative');
        }
        self::checkSize($this->output, self::MAX_OUTPUT_BYTES, 'the output is larger than 64 KB; store the data and send its id');
        if ($this->repeat === null) {
            $this->checkNext($nextSteps);
        }

        $encoded = CallResponse::json(self::present([
            'output' => $this->output,
            'next' => $this->next === '' ? null : $this->next,
            'progress' => $this->progress === null ? null : self::present(get_object_vars($this->progress)),
            'repeat' => $this->repeat === null ? null : $this->repeatBody($this->repeat),
        ]));
        if (strlen($encoded) > self::MAX_ANSWER_BYTES) {
            throw CallException::invalidAnswer('the answer is larger than 96 KB');
        }

        return $encoded;
    }

    /**
     * Leaves the next step out only when there is one.
     *
     * @param non-empty-list<string> $nextSteps
     */
    private function checkNext(array $nextSteps): void
    {
        $next = $this->next ?? '';
        if ($next === '' ? count($nextSteps) > 1 : !in_array($next, $nextSteps, true)) {
            throw CallException::invalidAnswer('next must be one of: ' . implode(', ', $nextSteps));
        }
    }

    private function repeatBody(StepRepeat $repeat): \stdClass
    {
        if (($this->next ?? '') !== '' || $this->output !== null) {
            throw CallException::invalidAnswer('an answer with repeat has no next and no output');
        }
        if ($repeat->afterSeconds < 0 || $repeat->afterSeconds > self::MAX_AFTER_SECONDS) {
            throw CallException::invalidAnswer('afterSeconds must be 0 to ' . self::MAX_AFTER_SECONDS);
        }
        self::checkSize($repeat->position, self::MAX_POSITION_BYTES, 'the position is larger than 4 KB');

        return self::present([
            'position' => $repeat->position,
            'afterSeconds' => $repeat->afterSeconds === 0 ? null : $repeat->afterSeconds,
        ]);
    }

    private static function checkSize(mixed $value, int $maxBytes, string $tooLarge): void
    {
        try {
            $size = strlen(CallResponse::json($value));
        } catch (\JsonException $error) {
            throw CallException::invalidAnswer('the answer cannot be written as JSON', $error);
        }
        if ($size > $maxBytes) {
            throw CallException::invalidAnswer($tooLarge);
        }
    }

    /** @param array<string, mixed> $values */
    private static function present(array $values): \stdClass
    {
        return (object) array_filter($values, static fn (mixed $value): bool => $value !== null);
    }
}
