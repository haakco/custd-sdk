import type { AdminSiteListResponse } from "./admin-sites.js";
import type { AdminSite } from "./shared-types.js";
/** A site's write key belongs to its browser or server, so an admin answer never passes one on. */
export declare function withoutWriteKey(site: AdminSite): AdminSite;
export declare function withoutWriteKeys(answer: AdminSiteListResponse): AdminSiteListResponse;
