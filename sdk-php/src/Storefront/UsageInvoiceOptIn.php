<?php

declare(strict_types=1);

namespace HaakCo\Custd\Storefront;

/** Platform staff acting for a company must name buyerEmail; a company's own members must not. */
final readonly class UsageInvoiceOptIn
{
    public function __construct(
        public bool $invoiceOnlyAttested,
        public ?string $buyerEmail = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $payload = [
            'invoiceOnlyAttested' => $this->invoiceOnlyAttested,
        ];
        if ($this->buyerEmail !== null) {
            $payload['buyerEmail'] = $this->buyerEmail;
        }

        return $payload;
    }
}
