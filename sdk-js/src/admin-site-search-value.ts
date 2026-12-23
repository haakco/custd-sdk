// What search did around a fixed finding, and which search landing pages lead
// to a Site's goals. SiteDomainAdminClient sends them. A number Custd could
// not measure is absent, never 0.

/** getFindingSearchImpact compares this many days before and after the fix when days is omitted. */
export const SITE_FINDING_IMPACT_DEFAULT_DAYS = 28;
export const SITE_FINDING_IMPACT_MIN_DAYS = 7;
export const SITE_FINDING_IMPACT_MAX_DAYS = 90;
/** getSearchValue reads this many days when days is omitted. */
export const SITE_SEARCH_VALUE_DEFAULT_DAYS = 28;
export const SITE_SEARCH_VALUE_MAX_DAYS = 90;
/** The most goal event types one getSearchValue call names. */
export const SITE_SEARCH_VALUE_MAX_GOALS = 5;
/** The most pages a search value read returns. */
export const SITE_SEARCH_VALUE_MAX_PAGES = 50;
