<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\WorkflowTiming;

use HaakCo\Custd\Admin\AdminWorkflowException;

/** What BatchResult offers beside its fields. */
trait BatchResultHelpers
{
    /**
     * requireAccepted throws when any item was rejected. Callers that append
     * observed facts should use this rather than inspecting counts, because a 200
     * response with a rejected item is not a durable append.
     */
    public function requireAccepted(): self
    {
        if ($this->rejected === 0) {
            return $this;
        }
        $reasons = [];
        foreach ($this->results as $result) {
            if (!$result->accepted) {
                $reasons[] = sprintf('item %d (%s): %s', $result->index, $result->idempotencyKey, $result->errorCode);
            }
        }
        throw new AdminWorkflowException(
            422,
            sprintf(
                '%d of %d observations were rejected: %s',
                $this->rejected,
                count($this->results),
                implode('; ', $reasons),
            ),
            'workflow_timing_batch_rejected',
            'retry only the rejected items after correcting their facts',
        );
    }
}
