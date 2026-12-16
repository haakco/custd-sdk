/**
 * Staff domain release: HaakCo staff see every company's holdings of an exact name and release the
 * ones one company holds, so another company can prove and hold it. Needs `platform.domains.release`.
 */

import type { RequestOptions } from "./index.js";

/** Where a company holds a name. */
export const DomainHoldingSurface = {
  App: "app",
  SignIn: "sign_in",
  ReplyEmail: "reply_email",
  CompanyDomain: "company_domain",
} as const;
export type DomainHoldingSurface = (typeof DomainHoldingSurface)[keyof typeof DomainHoldingSurface];

/** How far a holding's release has gone. */
export const DomainHoldingState = { Held: "held", Releasing: "releasing", Released: "released" } as const;
export type DomainHoldingState = (typeof DomainHoldingState)[keyof typeof DomainHoldingState];

/** Why a holding cannot be released now; `resolver_unavailable` means the name's DNS could not be read. */
export const DomainHoldingInUse = {
  DNSPointsHere: "dns_points_here",
  MailRoutesHere: "mail_routes_here",
  PeopleSignIn: "people_sign_in",
  ResolverUnavailable: "resolver_unavailable",
} as const;
export type DomainHoldingInUse = (typeof DomainHoldingInUse)[keyof typeof DomainHoldingInUse];

/** A 409: the name's DNS still sends traffic, mail or sign-ins here; nothing was released. */
export const DOMAIN_IN_USE_CODE = "domain_in_use";
/** A 503: the name's DNS could not be read; nothing was released. */
export const DOMAIN_ROUTE_UNKNOWN_CODE = "domain_route_unknown";
/** A 404: the company holds no part of the name. */
export const DOMAIN_NOT_HELD_CODE = "domain_not_held";
/** A 400: a release needs a reason. */
export const DOMAIN_RELEASE_REASON_REQUIRED_CODE = "domain_release_reason_required";
/** A 503: a surface could not say who holds the name; retry. */
export const DOMAIN_HOLDERS_UNAVAILABLE_CODE = "domain_holders_unavailable";
/** A 503: a surface could not release its holding; retry to finish the release. */
export const DOMAIN_RELEASE_UNAVAILABLE_CODE = "domain_release_unavailable";

/**
 * One company's hold of a name on one surface. `reference` is the surface's own id for it; `stops`
 * says what stops working for the holder and `permanent` what cannot be undone, if anything.
 * `inUse` and `inUseDetail` say why it cannot be released now.
 */
export type DomainHolding = {
  companySlug: string;
  companyName: string;
  surface: DomainHoldingSurface;
  reference: string;
  state: DomainHoldingState;
  inUse?: DomainHoldingInUse;
  inUseDetail?: string;
  stops: string;
  permanent?: string;
};

/** Every company's holdings of one exact name. */
export type DomainHolderList = { name: string; holders: DomainHolding[] };

/**
 * Releases every holding `companySlug` has of the exact `name`; names under it are not released.
 * `reason` (1 to 512 characters) is shown to the holder in its activity.
 */
export type DomainReleaseRequest = { name: string; companySlug: string; reason: string };

/** The company's holdings of the name after the release. */
export type DomainRelease = { name: string; companySlug: string; holdings: DomainHolding[] };

type AdminRequester = <T>(method: string, path: string, body?: unknown, options?: RequestOptions) => Promise<T>;

/** The platform operator's release of a name one company holds; needs `platform.domains.release`. */
export class DomainReleaseAdminClient {
  constructor(private readonly request: AdminRequester) {}

  /** Every company's holdings of the exact name. It changes nothing, so it is the dry run of a release. */
  listDomainHolders(name: string, options?: RequestOptions): Promise<DomainHolderList> {
    return this.request("GET", `/domain-holders?${new URLSearchParams({ name })}`, undefined, options);
  }

  /**
   * Releases every holding the company has of the name. DOMAIN_IN_USE_CODE and
   * DOMAIN_ROUTE_UNKNOWN_CODE release nothing; repeating a release finishes one left part done.
   */
  releaseDomain(body: DomainReleaseRequest, options?: RequestOptions): Promise<DomainRelease> {
    return this.request("POST", "/domain-releases", body, options);
  }
}
