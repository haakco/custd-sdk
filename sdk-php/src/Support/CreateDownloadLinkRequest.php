<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** Request payload to create a short-lived signed attachment download URL. */
final readonly class CreateDownloadLinkRequest
{
    public function __construct(
        public ?string $accountId = null,
        public ?string $disposition = null,
        public ?int $ttlSeconds = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $out = [];
        if ($this->accountId !== null && $this->accountId !== '') {
            $out['accountId'] = $this->accountId;
        }
        if ($this->disposition !== null && $this->disposition !== '') {
            $out['disposition'] = $this->disposition;
        }
        if ($this->ttlSeconds !== null) {
            $out['ttlSeconds'] = $this->ttlSeconds;
        }

        return $out;
    }
}
