/** Header carrying the visitor's address, signed by Custd, on each request it passes to a hosted app. */
export declare const CUSTD_VISITOR_ADDRESS_HEADER = "X-Custd-Visitor-Address";
/** Environment value a hosted app checks the signed address with. */
export declare const CUSTD_VISITOR_PUBLIC_KEY_ENV = "CUSTD_VISITOR_PUBLIC_KEY";
/** Environment value listing the platform's proxies, for {@link custdForwardedVisitorAddress}. */
export declare const CUSTD_TRUSTED_PROXY_CIDRS_ENV = "CUSTD_TRUSTED_PROXY_CIDRS";
/** The signed visitor address of one request to a hosted app. */
export type CustdVisitorAddressInput = {
    /** The app's `CUSTD_VISITOR_PUBLIC_KEY`. */
    publicKey: string | undefined;
    /** The app's `CUSTD_ENVIRONMENT_ID`. */
    environmentId: string | undefined;
    /** The `X-Custd-Visitor-Address` header exactly as received. */
    header: unknown;
    /** How far the signed time may be from now, either way. Default 300 seconds. */
    toleranceSeconds?: number;
    /** Current Unix time in seconds. For tests. */
    nowUnix?: number;
};
/**
 * The visitor's address when Custd signed it for this environment recently. Null for anything else,
 * including a missing or malformed value; never throws.
 */
export declare function verifyCustdVisitorAddress(input: CustdVisitorAddressInput): string | null;
/**
 * The visitor's address from `X-Forwarded-For`: the last entry that is not one of the platform's
 * proxies (`CUSTD_TRUSTED_PROXY_CIDRS`: comma-separated ranges or addresses). Entries before it are
 * the caller's own claim and are ignored. Null when there is no such entry, or when an entry or a
 * range cannot be read.
 */
export declare function custdForwardedVisitorAddress(forwardedFor: string | null | undefined, trustedProxyCidrs: string | undefined): string | null;
