/** The routes, below /api/v1, that choose their company with the `companySlug` query. Billing calls add it themselves. */
const ROUTES = [
    "/admin/",
    "/domains",
    "/site-domains",
    "/sites/",
    "/error-issues",
    "/error-sourcemaps",
    "/releases/",
    "/notification-destinations",
];
const OTHER_COMPANY_ROUTES = /^\/sites\/[^/]+\/config$|^\/site-domains\/ai-owner-handoffs$/;
/** Names the client's acting company in a path's `companySlug` query, unless the call names one. */
export function withActingCompany(company, path) {
    const [route = "", query = ""] = path.split("?", 2);
    if (company === "" || !ROUTES.some((prefix) => route.startsWith(prefix)) || OTHER_COMPANY_ROUTES.test(route)) {
        return path;
    }
    const params = new URLSearchParams(query);
    if (params.get("companySlug")) {
        return path;
    }
    params.set("companySlug", company);
    return `${route}?${params.toString()}`;
}
