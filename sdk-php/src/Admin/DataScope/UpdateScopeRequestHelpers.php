<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\DataScope;

/** What UpdateScopeRequest offers beside its fields. */
trait UpdateScopeRequestHelpers
{
    /** Refuses what Custd would refuse, before a request is sent. */
    private function assertValid(): void
    {
        if ($this->name === null && $this->status === null) {
            throw new \InvalidArgumentException('custd: data scope update requires a name or a status');
        }
        if ($this->name !== null) {
            DataScopeValidation::assertName($this->name, 'data scope');
        }
        if ($this->status !== null) {
            DataScopeValidation::assertStatus($this->status, 'data scope');
        }
    }
}
