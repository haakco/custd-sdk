<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\DataScope;

/** What CreateScopeRequest offers beside its fields. */
trait CreateScopeRequestHelpers
{
    /** Refuses what Custd would refuse, before a request is sent. */
    private function assertValid(): void
    {
        DataScopeValidation::assertCode($this->code, 'data scope');
        DataScopeValidation::assertName($this->name, 'data scope');
    }
}
