<?php

declare(strict_types=1);

namespace HaakCo\Custd\Provisioning;

/**
 * ProducerEnvironmentUpdateRequest sets the environment recorded for a producer: the authenticated
 * default for events that do not declare their own. allowedEnvironments replaces the environments its
 * events may declare: null leaves them unchanged, and an empty list allows every environment.
 */
final readonly class ProducerEnvironmentUpdateRequest
{
    /** @param list<string>|null $allowedEnvironments */
    public function __construct(
        public string $environment,
        public ?array $allowedEnvironments = null,
    ) {
    }

    /** @return array{environment: string, allowedEnvironments?: list<string>} */
    public function serialise(): array
    {
        $body = ['environment' => $this->environment];
        if ($this->allowedEnvironments !== null) {
            $body['allowedEnvironments'] = $this->allowedEnvironments;
        }

        return $body;
    }
}
