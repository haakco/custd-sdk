<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

/**
 * BindAuthDomainRequest reserves a hostname for the environment. A proven company
 * domain of the same company (the domain itself or a parent of it) must cover the host.
 */
final readonly class BindAuthDomainRequest
{
    public function __construct(public string $host)
    {
    }

    /** @return array{host: string} */
    public function serialise(): array
    {
        return ['host' => $this->host];
    }
}
