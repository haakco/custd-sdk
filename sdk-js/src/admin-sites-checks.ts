import type { AdminSiteListResponse } from "./admin-sites.js";
import type { AdminSite } from "./shared-types.js";

/** A site's write key belongs to its browser or server, so an admin answer never passes one on. */
export function withoutWriteKey(site: AdminSite): AdminSite {
  const { writeKey: _writeKey, ...described } = site as AdminSite & { writeKey?: unknown };
  return described;
}

export function withoutWriteKeys(answer: AdminSiteListResponse): AdminSiteListResponse {
  return { ...answer, sites: answer.sites.map(withoutWriteKey) };
}
