/** Scopes an application may request beyond `openid`; each releases the claims named for it. */
export declare const APPLICATION_IDENTITY_SCOPES: {
    readonly profile: "profile";
    readonly email: "email";
    readonly phone: "phone";
    readonly address: "address";
};
/** The OIDC address claim. Its keys are snake_case, unlike the profile API's address. */
export type ApplicationIdentityAddressClaim = {
    street_address?: string;
    locality?: string;
    region?: string;
    postal_code?: string;
    /** ISO 3166-1 alpha-2. */
    country?: string;
    formatted?: string;
};
/**
 * The OIDC standard claims Custd issues on an application ID token and serves from userinfo. A claim
 * is absent when its scope was not granted, its field is hidden from the application, or it has no
 * value. Key accounts by `(iss, sub)`, never by `email`, and trust `email` only when `email_verified`.
 */
export type ApplicationIdentityClaims = {
    /** The application principal ID. */
    sub: string;
    name?: string;
    given_name?: string;
    family_name?: string;
    /** Only a public http(s) URL; a Custd-managed photo issues none. */
    picture?: string;
    locale?: string;
    /** IANA time zone name. */
    zoneinfo?: string;
    /** Newest issued profile value, in epoch seconds. */
    updated_at?: number;
    email?: string;
    email_verified?: boolean;
    /** E.164. */
    phone_number?: string;
    /** Always false until Custd verifies phone numbers. */
    phone_number_verified?: boolean;
    address?: ApplicationIdentityAddressClaim;
};
/** Validates a userinfo response or decoded ID token payload and returns only the standard claims. */
export declare function parseApplicationIdentityClaims(json: unknown): ApplicationIdentityClaims;
/**
 * Reads the claims of an ID token the application received directly from the token endpoint. It does
 * not verify the signature: a server that authorizes on the token must verify it with a JWT library.
 */
export declare function readApplicationIdentityClaims(idToken: string): ApplicationIdentityClaims;
