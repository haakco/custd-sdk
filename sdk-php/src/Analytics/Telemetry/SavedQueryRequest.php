<?php

declare(strict_types=1);

namespace HaakCo\Custd\Analytics\Telemetry;

/** Saves an investigation query. Without a queryUuid Custd creates a new one; with it that query is replaced. */
final readonly class SavedQueryRequest
{
    /**
     * @param SavedQuerySignal::* $signalKind
     * @param array<string, mixed> $filter
     */
    public function __construct(
        public string $queryName,
        public string $signalKind,
        public array $filter,
        public ?string $queryUuid = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $body = [
            'queryName' => $this->queryName,
            'signalKind' => $this->signalKind,
            'filter' => (object) $this->filter,
        ];
        if ($this->queryUuid !== null) {
            $body['queryUuid'] = $this->queryUuid;
        }

        return $body;
    }
}
