<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\DataScope;

/** What UpdateResourceRequest offers beside its fields. */
trait UpdateResourceRequestHelpers
{
    /** Refuses what Custd would refuse, before a request is sent. */
    private function assertValid(): void
    {
        if ($this->name === null && $this->status === null) {
            throw new \InvalidArgumentException('custd: data scope resource update requires a name or a status');
        }
        if ($this->name !== null) {
            DataScopeValidation::assertName($this->name, 'data scope resource');
        }
        if ($this->status !== null) {
            DataScopeValidation::assertStatus($this->status, 'data scope resource');
        }
    }
}
