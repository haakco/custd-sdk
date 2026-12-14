<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

/** MintAuthDomainRequest names the readable subdomain label for a platform-generated issuer hostname (<label>.auth.custd.com). */
final readonly class MintAuthDomainRequest
{
    public function __construct(public string $label)
    {
    }

    /** @return array{label: string} */
    public function serialise(): array
    {
        return ['label' => $this->label];
    }
}
