<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** Filters for the signed-in company's help tickets; limit is 1 to 100 (default 50). */
final readonly class HelpTicketListQuery
{
    /** @param ListAccountHelpTicketsStatus::*|null $status */
    public function __construct(
        public ?string $status = null,
        public ?int $limit = null,
        public ?string $cursor = null,
    ) {
    }
}
