<?php

declare(strict_types=1);

namespace HaakCo\Custd\Workflows;

use HaakCo\Custd\Fields;

/** One step of a run that Custd asks your app to do. JSON objects in it are \stdClass. */
final readonly class StepCall
{
    /**
     * @param string $repeatKey The same for every attempt at this step.
     * @param non-empty-list<string> $nextSteps The steps the answer may name as next. 'end' finishes the run.
     * @param mixed $input What the run was started with.
     * @param string|null $reference Your id for what the run is about, when the run was started with one.
     * @param mixed $previousOutput The output of the last finished call.
     * @param mixed $position What this step last asked to be repeated with.
     */
    public function __construct(
        public string $repeatKey,
        public int $attempt,
        public array $nextSteps,
        public string $runUuid,
        public string $workflowKey,
        public int $workflowVersion,
        public string $stepKey,
        public mixed $input = null,
        public ?string $reference = null,
        public mixed $previousOutput = null,
        public mixed $position = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $repeatKey = Fields::string($payload, 'repeatKey');
        $nextSteps = Fields::strings($payload, 'nextSteps');
        $runUuid = Fields::string($payload, 'runUuid');
        $workflowKey = Fields::string($payload, 'workflowKey');
        $stepKey = Fields::string($payload, 'stepKey');
        if (
            $repeatKey === ''
            || $nextSteps === []
            || in_array('', $nextSteps, true)
            || $runUuid === ''
            || $workflowKey === ''
            || $stepKey === ''
        ) {
            throw CallException::invalidRequest();
        }

        return new self(
            $repeatKey,
            Fields::integer($payload, 'attempt'),
            $nextSteps,
            $runUuid,
            $workflowKey,
            Fields::integer($payload, 'workflowVersion'),
            $stepKey,
            Fields::raw($payload, 'input'),
            Fields::optionalString($payload, 'reference'),
            Fields::raw($payload, 'previousOutput'),
            Fields::raw($payload, 'position'),
        );
    }
}
