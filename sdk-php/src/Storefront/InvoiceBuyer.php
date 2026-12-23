<?php

declare(strict_types=1);

namespace HaakCo\Custd\Storefront;

/**
 * The company address an invoice is billed to. Platform staff acting for a company must name it; a
 * company's own invoices are billed to the signed-in person.
 */
final readonly class InvoiceBuyer
{
    public function __construct(
        public string $buyerEmail,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return ['buyerEmail' => $this->buyerEmail];
    }
}
