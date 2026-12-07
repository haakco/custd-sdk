<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

final readonly class SiteProbeSpec
{
    /**
     * @param SiteProbeKind::* $kind
     * @param SiteProbeProtocol::*|null $protocol
     */
    public function __construct(
        public string $kind,
        public ?int $port = null,
        public ?string $protocol = null,
    ) {
    }

    /** @return array{kind: string, port?: int, protocol?: string} */
    public function toPayload(): array
    {
        $payload = ['kind' => $this->kind];
        if ($this->port !== null) {
            $payload['port'] = $this->port;
        }
        if ($this->protocol !== null) {
            $payload['protocol'] = $this->protocol;
        }

        return $payload;
    }
}
