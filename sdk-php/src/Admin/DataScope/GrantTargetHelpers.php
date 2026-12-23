<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\DataScope;

/** What GrantTarget offers beside its fields. */
trait GrantTargetHelpers
{
    /** The closed grant-target discriminators. */
    public const KINDS = ['parent', 'sub_client', 'resource'];

    /** Refuses what Custd would refuse, before a request is sent. */
    private function assertValid(): void
    {
        switch ($this->kind) {
            case 'parent':
                if ($this->scopeUuid !== null || $this->resourceUuid !== null) {
                    throw new \InvalidArgumentException('custd: a parent target carries no scope or resource');
                }

                return;
            case 'sub_client':
                if ($this->scopeUuid === null || !DataScopeValidation::isUuid($this->scopeUuid) || $this->resourceUuid !== null) {
                    throw new \InvalidArgumentException('custd: a sub_client target requires scopeUuid and no resourceUuid');
                }

                return;
            case 'resource':
                if (
                    $this->scopeUuid === null || !DataScopeValidation::isUuid($this->scopeUuid)
                    || $this->resourceUuid === null || !DataScopeValidation::isUuid($this->resourceUuid)
                ) {
                    throw new \InvalidArgumentException('custd: a resource target requires scopeUuid and resourceUuid');
                }

                return;
            default:
                throw new \InvalidArgumentException(
                    'custd: data scope grant target kind must be "parent", "sub_client" or "resource"'
                );
        }
    }
}
