<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** Request payload to link a staff ticket to an application environment account. */
final readonly class LinkTicketAccountRequest
{
    public function __construct(
        public string $accountId,
        public string $environmentUuid,
        public ?string $accountName = null,
    ) {
    }

    /** @return array<string, string> */
    public function serialise(): array
    {
        $out = [
            'accountId' => $this->accountId,
            'environmentUuid' => $this->environmentUuid,
        ];
        if ($this->accountName !== null && $this->accountName !== '') {
            $out['accountName'] = $this->accountName;
        }

        return $out;
    }
}
