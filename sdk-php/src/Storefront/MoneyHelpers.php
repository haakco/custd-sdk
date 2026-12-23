<?php

declare(strict_types=1);

namespace HaakCo\Custd\Storefront;

/** What Money offers beside its fields. */
trait MoneyHelpers
{
    /** Refuses what Custd would refuse, before a request is sent. */
    private function assertValid(): void
    {
        if (preg_match('/^[A-Z]{3}$/D', $this->currency) !== 1 || preg_match('/^(0|-?[1-9][0-9]{0,18})$/D', $this->amountMinor) !== 1) {
            throw new \InvalidArgumentException('Invalid storefront money');
        }

        $negative = str_starts_with($this->amountMinor, '-');
        $digits = $negative ? substr($this->amountMinor, 1) : $this->amountMinor;
        if (strlen($digits) === 19 && strcmp($digits, $negative ? '9223372036854775808' : '9223372036854775807') > 0) {
            throw new \InvalidArgumentException('Storefront money overflows int64');
        }
    }
}
