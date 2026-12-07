<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/** SiteMailSendersRequest replaces the addresses a domain sends mail from; an empty list removes them all. */
final readonly class SiteMailSendersRequest
{
    /** @param list<SiteMailSender> $senders */
    public function __construct(public array $senders)
    {
    }

    /** @return array{senders: list<array{address: string, name: string}>} */
    public function toPayload(): array
    {
        return ['senders' => array_map(
            static fn (SiteMailSender $sender): array => $sender->toPayload(),
            $this->senders,
        )];
    }
}
