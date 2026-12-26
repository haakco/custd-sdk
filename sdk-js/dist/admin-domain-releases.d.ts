import { type ApiRequester, type RequestOptions } from "./request.js";
import type { DomainHoldingState, DomainHoldingSurface } from "./shared-types.js";
/** Domain holder list. */
export type DomainHolderList = {
    name: string;
    holders: DomainHolding[];
};
/** Domain holding. */
export type DomainHolding = {
    companySlug: string;
    companyName: string;
    surface: DomainHoldingSurface;
    /** The surface's own id for the holding. */
    reference: string;
    state: DomainHoldingState;
    /** What stops working for the holder. */
    stops: string;
    inUse?: DomainHoldingInUse;
    inUseDetail?: string;
    /** What cannot be undone, if anything. */
    permanent?: string;
};
/** Domain holding in use. */
export declare const DomainHoldingInUse: {
    readonly DNSPointsHere: "dns_points_here";
    readonly MailRoutesHere: "mail_routes_here";
    readonly PeopleSignIn: "people_sign_in";
    readonly ResolverUnavailable: "resolver_unavailable";
};
/** Domain holding in use. */
export type DomainHoldingInUse = (typeof DomainHoldingInUse)[keyof typeof DomainHoldingInUse];
/** Domain release. */
export type DomainRelease = {
    name: string;
    companySlug: string;
    holdings: DomainHolding[];
};
/** Domain release request. */
export type DomainReleaseRequest = {
    /** The exact name, such as www.example.com. Names under it are not released. At most 253 characters. */
    name: string;
    /** 1 to 100 characters. */
    companySlug: string;
    /** Why staff release it; the holder sees it in its activity. 1 to 512 characters. */
    reason: string;
};
/** Who holds a domain, and its release. */
export declare class DomainReleaseAdminClient {
    private readonly request;
    constructor(request: ApiRequester);
    /**
     * List who holds a name.
     * @param name The exact name, such as www.example.com.
     */
    listDomainHolders(name: string, options?: RequestOptions): Promise<DomainHolderList>;
    /** Release a name one company holds. */
    releaseDomain(body: DomainReleaseRequest, options?: RequestOptions): Promise<DomainRelease>;
}
