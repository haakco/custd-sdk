<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** The server's CPU and memory requests and limits. A null limit means none. */
final readonly class ServerResources
{
    public function __construct(
        public int $cpuRequestMillicores,
        public int $memoryRequestMib,
        public ?int $cpuLimitMillicores = null,
        public ?int $memoryLimitMib = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'cpuRequestMillicores'),
            Fields::integer($payload, 'memoryRequestMib'),
            Fields::optionalInteger($payload, 'cpuLimitMillicores'),
            Fields::optionalInteger($payload, 'memoryLimitMib'),
        );
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return array_filter([
            'cpuRequestMillicores' => $this->cpuRequestMillicores,
            'cpuLimitMillicores' => $this->cpuLimitMillicores,
            'memoryRequestMib' => $this->memoryRequestMib,
            'memoryLimitMib' => $this->memoryLimitMib,
        ], static fn (?int $value): bool => $value !== null);
    }
}
