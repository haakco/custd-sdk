<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/** StartSiteDomainMoveRequest begins tracking a move-in, move-out, or nameserver change. */
final readonly class StartSiteDomainMoveRequest
{
    /**
     * @param SiteDomainMoveDirection::* $direction
     * @param list<DNSExpectation> $expectedRecords
     */
    public function __construct(
        public string $direction,
        public array $expectedRecords,
        public ?int $durationHours = null,
        public ?int $requiredMatches = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function toPayload(): array
    {
        $payload = [
            'direction' => $this->direction,
            'expectedRecords' => array_map(
                static fn (DNSExpectation $item): array => $item->toPayload(),
                $this->expectedRecords,
            ),
        ];
        if ($this->durationHours !== null) {
            $payload['durationHours'] = $this->durationHours;
        }
        if ($this->requiredMatches !== null) {
            $payload['requiredMatches'] = $this->requiredMatches;
        }

        return $payload;
    }
}
