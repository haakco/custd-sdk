<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/**
 * SiteTrendEmptyCause names the values of emptyCause on the trend reads: why there is nothing to show.
 * A value Custd adds later still decodes as a plain string.
 */
final class SiteTrendEmptyCause
{
    public const NO_MATCHING_TERMS = 'no_matching_terms';
    public const NO_DATA_YET = 'no_data_yet';
    public const SOURCE_UNAVAILABLE = 'source_unavailable';
}
