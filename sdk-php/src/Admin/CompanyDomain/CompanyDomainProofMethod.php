<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CompanyDomain;

/** How a company domain was proven. */
final class CompanyDomainProofMethod
{
    /** By its DNS record. */
    public const DNS = 'dns';
    /** On staff confirmation. */
    public const OPERATOR = 'operator';
}
