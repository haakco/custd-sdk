// Public web data about a Site and its competitors: the domains Custd
// inventories, their pages, topic interest, the content gap, and the Site's
// keyword lists with their search clusters. SiteDomainAdminClient sends them.
// A site-bound credential may omit siteUuid for its own Site.

/** A 404 on deleteKeywordList or getKeywordClusters: the Site has no list of that name. */
export const SITE_KEYWORD_LIST_NOT_FOUND_CODE = "site_keyword_list_not_found";
/** A 409 on saveKeywordList: the Site keeps the most lists; delete one first. */
export const SITE_KEYWORD_LIST_LIMIT_CODE = "site_keyword_list_limit";

/** Where keyword demand and related keywords come from. */
export const SITE_KEYWORD_DEMAND_SOURCE_BING = "bing_keyword_research";

/** Where a page was found; newer sources may appear. */
export const SiteWebPageSource = {
  Sitemap: "sitemap",
  Wayback: "wayback",
} as const;
