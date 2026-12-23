/**
 * Staff domain release: HaakCo staff see every company's holdings of an exact name and release the
 * ones one company holds, so another company can prove and hold it. Needs `platform.domains.release`.
 */
/** A 409: the name's DNS still sends traffic, mail or sign-ins here; nothing was released. */
export declare const DOMAIN_IN_USE_CODE = "domain_in_use";
/** A 503: the name's DNS could not be read; nothing was released. */
export declare const DOMAIN_ROUTE_UNKNOWN_CODE = "domain_route_unknown";
/** A 404: the company holds no part of the name. */
export declare const DOMAIN_NOT_HELD_CODE = "domain_not_held";
/** A 400: a release needs a reason. */
export declare const DOMAIN_RELEASE_REASON_REQUIRED_CODE = "domain_release_reason_required";
/** A 503: a surface could not say who holds the name; retry. */
export declare const DOMAIN_HOLDERS_UNAVAILABLE_CODE = "domain_holders_unavailable";
/** A 503: a surface could not release its holding; retry to finish the release. */
export declare const DOMAIN_RELEASE_UNAVAILABLE_CODE = "domain_release_unavailable";
