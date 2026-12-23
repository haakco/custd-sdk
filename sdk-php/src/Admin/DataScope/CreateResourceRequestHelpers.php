<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\DataScope;

/** What CreateResourceRequest offers beside its fields. */
trait CreateResourceRequestHelpers
{
    /** Refuses what Custd would refuse, before a request is sent. */
    private function assertValid(): void
    {
        DataScopeValidation::assertCode($this->code, 'data scope resource');
        DataScopeValidation::assertName($this->name, 'data scope resource');
    }
}
