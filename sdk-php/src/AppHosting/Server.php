<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/**
 * The app server, built from the selected GitHub repository. runtime is one of dotnet, go, laravel, node, php,
 * python, ruby or rust. DATABASE_URL, the S3_* names and CUSTD_* names are reserved and may not appear in env.
 */
final readonly class Server
{
    /** @param list<EnvVar> $env */
    public function __construct(
        public string $repositorySelectionUuid,
        public string $runtime,
        public string $healthPath,
        public int $port,
        public ServerResources $resources,
        public ?string $runtimeVersion = null,
        public array $env = [],
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'repositorySelectionUuid'),
            Fields::string($payload, 'runtime'),
            Fields::string($payload, 'healthPath'),
            Fields::integer($payload, 'port'),
            ServerResources::fromPayload(Fields::object($payload, 'resources')),
            Fields::optionalString($payload, 'runtimeVersion'),
            array_map(EnvVar::fromPayload(...), Fields::optionalObjects($payload, 'env') ?? []),
        );
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $payload = [
            'repositorySelectionUuid' => $this->repositorySelectionUuid,
            'runtime' => $this->runtime,
            'healthPath' => $this->healthPath,
            'port' => $this->port,
            'resources' => $this->resources->serialise(),
        ];
        if ($this->runtimeVersion !== null) {
            $payload['runtimeVersion'] = $this->runtimeVersion;
        }
        if ($this->env !== []) {
            $payload['env'] = array_map(static fn (EnvVar $value): array => $value->serialise(), $this->env);
        }

        return $payload;
    }
}
