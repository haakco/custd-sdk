/** A 404 on deleteKeywordList or getKeywordClusters: the Site has no list of that name. */
export declare const SITE_KEYWORD_LIST_NOT_FOUND_CODE = "site_keyword_list_not_found";
/** A 409 on saveKeywordList: the Site keeps the most lists; delete one first. */
export declare const SITE_KEYWORD_LIST_LIMIT_CODE = "site_keyword_list_limit";
/** Where keyword demand and related keywords come from. */
export declare const SITE_KEYWORD_DEMAND_SOURCE_BING = "bing_keyword_research";
/** Where a page was found; newer sources may appear. */
export declare const SiteWebPageSource: {
    readonly Sitemap: "sitemap";
    readonly Wayback: "wayback";
};
