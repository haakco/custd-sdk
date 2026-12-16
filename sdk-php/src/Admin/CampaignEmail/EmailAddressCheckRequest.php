<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

final readonly class EmailAddressCheckRequest
{
    /** @param list<string> $addresses */
    public function __construct(public array $addresses)
    {
    }

    /** @return array{addresses: list<string>} */
    public function serialise(): array
    {
        return ['addresses' => array_values($this->addresses)];
    }
}
