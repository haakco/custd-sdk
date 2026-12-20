<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/**
 * The app server, built from the selected GitHub repository. runtime is one of dotnet, go, laravel, node, python,
 * ruby or rust. buildCommand builds the server in sourceRoot; a compiled runtime's build must write the executable
 * runCommand names. runCommand starts the server, run in sourceRoot, the repository directory the build runs in (null
 * for its root). systemPackages are up to 16 unique operating system package names the build installs. secrets name
 * values written with Client::setSecret; the server starts once every one has a value. DATABASE_URL, the S3_* names
 * and CUSTD_* names are reserved and may not appear in env or secrets. routes are up to 16 path prefixes on the app's
 * own domain proxied to the server, such as "/api/" for SPA + API or "/" for full SSR; empty means "/api/" with a
 * static release and "/" without one.
 */
final readonly class Server
{
    /**
     * @param list<string> $runCommand
     * @param list<EnvVar> $env
     * @param list<SecretEnv> $secrets
     * @param list<string> $systemPackages
     * @param list<string> $buildCommand
     * @param list<Schedule> $schedules
     * @param list<string> $sourceExclude
     * @param list<string> $routes
     */
    public function __construct(
        public string $repositorySelectionUuid,
        public string $runtime,
        public string $healthPath,
        public int $port,
        public ServerResources $resources,
        public array $runCommand,
        public ?string $runtimeVersion = null,
        public array $env = [],
        public ?string $sourceRoot = null,
        public array $secrets = [],
        public array $systemPackages = [],
        public array $buildCommand = [],
        public array $schedules = [],
        public ?string $packageSize = null,
        public array $sourceExclude = [],
        public array $routes = [],
        public ?int $extraStorageGib = null,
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
            Fields::optionalStrings($payload, 'runCommand') ?? [],
            Fields::optionalString($payload, 'runtimeVersion'),
            array_map(EnvVar::fromPayload(...), Fields::optionalObjects($payload, 'env') ?? []),
            Fields::optionalString($payload, 'sourceRoot'),
            array_map(SecretEnv::fromPayload(...), Fields::optionalObjects($payload, 'secrets') ?? []),
            Fields::optionalStrings($payload, 'systemPackages') ?? [],
            Fields::optionalStrings($payload, 'buildCommand') ?? [],
            array_map(Schedule::fromPayload(...), Fields::optionalObjects($payload, 'schedules') ?? []),
            Fields::optionalString($payload, 'packageSize'),
            Fields::optionalStrings($payload, 'sourceExclude') ?? [],
            Fields::optionalStrings($payload, 'routes') ?? [],
            Fields::optionalInteger($payload, 'extraStorageGib'),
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
            'runCommand' => $this->runCommand,
        ];
        if ($this->runtimeVersion !== null) {
            $payload['runtimeVersion'] = $this->runtimeVersion;
        }
        if ($this->sourceRoot !== null) {
            $payload['sourceRoot'] = $this->sourceRoot;
        }
        if ($this->env !== []) {
            $payload['env'] = array_map(static fn (EnvVar $value): array => $value->serialise(), $this->env);
        }
        if ($this->secrets !== []) {
            $payload['secrets'] = array_map(static fn (SecretEnv $secret): array => $secret->serialise(), $this->secrets);
        }
        if ($this->buildCommand !== []) {
            $payload['buildCommand'] = $this->buildCommand;
        }
        if ($this->systemPackages !== []) {
            $payload['systemPackages'] = $this->systemPackages;
        }
        if ($this->schedules !== []) {
            $payload['schedules'] = array_map(static fn (Schedule $schedule): array => $schedule->serialise(), $this->schedules);
        }
        if ($this->packageSize !== null) {
            $payload['packageSize'] = $this->packageSize;
        }
        if ($this->sourceExclude !== []) {
            $payload['sourceExclude'] = $this->sourceExclude;
        }
        if ($this->routes !== []) {
            $payload['routes'] = $this->routes;
        }
        if ($this->extraStorageGib !== null) {
            $payload['extraStorageGib'] = $this->extraStorageGib;
        }

        return $payload;
    }
}
