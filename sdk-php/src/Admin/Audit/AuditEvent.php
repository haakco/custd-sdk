<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Audit;

use HaakCo\Custd\Fields;

/**
 * AuditEvent is one recorded action. Service, method, path (the route pattern) and permission describe a
 * request platform staff made for the company; other events leave them null.
 */
final readonly class AuditEvent
{
    /**
     * @param list<string> $actorRoles
     * @param list<AuditChange> $changes
     * @param AuditOutcome::* $outcome
     */
    public function __construct(
        public string $action,
        public string $actorDisplayName,
        public string $actorKind,
        public string $createdAt,
        public string $eventId,
        public string $outcome,
        public string $resourceType,
        public string $tenantSlug,
        public ?string $actorReference = null,
        public array $actorRoles = [],
        public array $changes = [],
        public ?string $correlationId = null,
        public mixed $details = null,
        public ?AuditDomainHistory $domainHistory = null,
        public ?AuditNetworkDisclosure $network = null,
        public ?string $operationId = null,
        public ?string $resourceId = null,
        public ?string $service = null,
        public ?string $method = null,
        public ?string $path = null,
        public ?string $permission = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $domainHistory = Fields::optionalObject($payload, 'domainHistory');
        $network = Fields::optionalObject($payload, 'network');

        return new self(
            Fields::string($payload, 'action'),
            Fields::string($payload, 'actorDisplayName'),
            Fields::string($payload, 'actorKind'),
            Fields::string($payload, 'createdAt'),
            Fields::string($payload, 'eventId'),
            Fields::string($payload, 'outcome'),
            Fields::string($payload, 'resourceType'),
            Fields::string($payload, 'tenantSlug'),
            Fields::optionalString($payload, 'actorReference'),
            Fields::optionalStrings($payload, 'actorRoles') ?? [],
            array_map(AuditChange::fromPayload(...), Fields::optionalObjects($payload, 'changes') ?? []),
            Fields::optionalString($payload, 'correlationId'),
            Fields::raw($payload, 'details'),
            $domainHistory === null ? null : AuditDomainHistory::fromPayload($domainHistory),
            $network === null ? null : AuditNetworkDisclosure::fromPayload($network),
            Fields::optionalString($payload, 'operationId'),
            Fields::optionalString($payload, 'resourceId'),
            Fields::optionalString($payload, 'service'),
            Fields::optionalString($payload, 'method'),
            Fields::optionalString($payload, 'path'),
            Fields::optionalString($payload, 'permission'),
        );
    }
}
