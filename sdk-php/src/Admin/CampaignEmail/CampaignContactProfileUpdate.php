<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

final readonly class CampaignContactProfileUpdate
{
    /** @param list<CampaignContactValue> $values */
    public function __construct(public string $email, public array $values)
    {
    }

    /** @return array{email: string, values: list<array<string, string|int|bool>>} */
    public function serialise(): array
    {
        return [
            'email' => $this->email,
            'values' => array_map(static fn (CampaignContactValue $value): array => $value->serialise(), $this->values),
        ];
    }
}
