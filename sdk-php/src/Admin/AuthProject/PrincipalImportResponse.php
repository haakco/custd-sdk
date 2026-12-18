<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

use HaakCo\Custd\Fields;

/** Summary and per-row outcomes returned after importing application principals. */
final readonly class PrincipalImportResponse
{
    /**
     * @param list<PrincipalImportRowResult> $results
     */
    public function __construct(
        public string $projectId,
        public string $environmentId,
        public int $total,
        public int $created,
        public int $linked,
        public int $refused,
        public array $results,
    ) {
    }

    public static function fromPayload(mixed $payload): self
    {
        $object = Fields::jsonObject($payload, 'auth-project principal import response');
        $results = [];
        foreach (Fields::objects($object, 'results') as $row) {
            $results[] = PrincipalImportRowResult::fromPayload($row);
        }

        return new self(
            Fields::string($object, 'projectId'),
            Fields::string($object, 'environmentId'),
            Fields::integer($object, 'total'),
            Fields::integer($object, 'created'),
            Fields::integer($object, 'linked'),
            Fields::integer($object, 'refused'),
            $results,
        );
    }
}
