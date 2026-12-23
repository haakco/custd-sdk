import { type AccessLogHourReplay, SiteDomainCalls } from "./admin-site-domain-calls.js";
import type { SiteTraffic } from "./admin-site-traffic.js";
import { apiPath, type CompanyRequestOptions, fillLists, type RequestOptions } from "./request.js";

/** A 409 on requestAudit: the tenant has not proven control of the domain yet. */
export const SITE_DOMAIN_NOT_VERIFIED_CODE = "site_domain_not_verified";
/** A 409 on connectSearch: this Custd deployment has no account or key for the provider. */
export const SITE_SEARCH_NOT_CONFIGURED_CODE = "site_search_not_configured";
/** A 404 on disconnectSearch: the domain is not connected to that provider. */
export const SITE_SEARCH_CONNECTION_NOT_FOUND_CODE = "site_search_connection_not_found";
/** A 409 on retrySearchImport: only a failing connection retries now; reconnect a revoked one. */
export const SITE_SEARCH_RETRY_NOT_FAILING_CODE = "site_search_retry_not_failing";

/**
 * SiteDomainAdminClient claims, verifies, audits and checks the domains a Site
 * serves, and reads their findings, outages, alert address and search numbers.
 * The routes live on the top-level /api/v1/site-domains surface, not under
 * /api/v1/admin. A system administrator names the tenant with `companySlug`;
 * a site-bound credential (site_domains.manage) reaches its own Site only.
 */
export class SiteDomainAdminClient extends SiteDomainCalls {
  /** Loads one hour of access logs again. The server takes whole UTC seconds. */
  async replayAccessLogHour(hourStart: Date | string, options?: RequestOptions): Promise<AccessLogHourReplay> {
    const start = typeof hourStart === "string" ? hourStart : hourStart.toISOString().replace(/\.\d{3}Z$/, "Z");
    return super.replayAccessLogHour(start, options);
  }

  /** Reads the domain's access-log traffic over UTC days `from`..`to` (YYYY-MM-DD); omitted, the server picks them. */
  async getTraffic(
    domainUuid: string,
    from?: string,
    to?: string,
    options?: CompanyRequestOptions,
  ): Promise<SiteTraffic> {
    return fillLists(
      await this.request<SiteTraffic>(
        "GET",
        apiPath("/site-domains/{domainUuid}/traffic", { domainUuid }, { from, to, companySlug: options?.companySlug }),
        undefined,
        options,
      ),
      siteTrafficLists,
    );
  }
}

const siteTrafficLists = [
  "countries",
  "crawlers",
  "days",
  "notFoundPaths",
  "referrerClasses",
  "referrers",
  "slowPaths",
  "slowPaths[].days",
  "statusClasses",
];
