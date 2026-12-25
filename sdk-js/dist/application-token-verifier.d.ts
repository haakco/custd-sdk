export declare const APPLICATION_TOKEN_ERROR_CODES: {
    readonly refused: "application_token_refused";
    readonly keysUnavailable: "application_token_keys_unavailable";
};
/**
 * Reported when an application access token is not acceptable: malformed,
 * wrongly signed, expired, or issued for another issuer, audience, or
 * environment. Never contains the token.
 */
export declare class ApplicationTokenRefusedError extends Error {
    readonly reason: string;
    readonly name = "ApplicationTokenRefusedError";
    readonly code: "application_token_refused";
    constructor(reason: string);
}
/**
 * Reported when the issuer's signing keys could not be read, so the token
 * could not be checked. Never contains the token.
 */
export declare class ApplicationTokenKeysUnavailableError extends Error {
    readonly name = "ApplicationTokenKeysUnavailableError";
    readonly code: "application_token_keys_unavailable";
    readonly cause?: unknown;
    constructor(detail: string, options?: {
        cause?: unknown;
    });
}
export type ApplicationTokenVerifierConfig = {
    /** Custd sign-in issuer, for example `https://login.custd.com/`. Trailing slash is not significant. */
    issuer: string;
    /** Application carrier audience the access token is issued for, not the OAuth client ID. */
    audience: string;
    /** Custd environment the application serves. Tokens from any other environment are refused. */
    environmentId: string;
    /** Defaults to `<issuer>/.well-known/jwks.json`. */
    jwksUrl?: string;
    /** Bounds how long signing keys are cached in milliseconds. Defaults to 15 minutes. */
    keyRefreshIntervalMs?: number;
    /** Allowed clock skew on expiry/nbf in seconds. Defaults to 30, maximum 120. */
    leewaySeconds?: number;
    /** Fetch implementation used to read signing keys. Defaults to `globalThis.fetch`. */
    fetch?: typeof fetch;
    /** Clock returning Unix epoch milliseconds; defaults to `Date.now`. */
    now?: () => number;
};
/**
 * Signed-in person a verified application access token acts for.
 * Key accounts by `(issuer, subject)`.
 */
export type ApplicationPrincipal = {
    subject: string;
    environmentId: string;
    organisationId: string;
    role: string;
    roles: string[];
    permissions: string[];
    acr: string;
    authTime: Date | null;
    amr: string[];
    groups: string[];
    expiresAt: Date;
};
/** Reports whether the principal holds `permission`. */
export declare function hasPermission(principal: ApplicationPrincipal, permission: string): boolean;
/** Reports whether the principal holds at least one permission in `permissions`. */
export declare function hasAnyPermission(principal: ApplicationPrincipal, ...permissions: string[]): boolean;
/** Reports whether the principal holds every permission in `permissions`. */
export declare function hasAllPermissions(principal: ApplicationPrincipal, ...permissions: string[]): boolean;
/**
 * Derives the group Custd assigns for one environment and audience:
 * `custd-group-<environmentId>-<audienceSlug>`. Audiences longer than 48
 * characters are truncated, trimmed of outer hyphens, and suffixed with the
 * first 8 hex characters of their SHA-256 digest.
 */
export declare function applicationAudienceGroup(environmentId: string, audience: string): string;
export type ApplicationTokenMiddlewareRequest = {
    headers?: Record<string, string | string[] | undefined>;
    custdPrincipal?: ApplicationPrincipal;
};
export type ApplicationTokenMiddlewareResponse = {
    statusCode?: number;
    setHeader?: (name: string, value: string) => void;
    end?: (body?: string) => void;
};
export type ApplicationTokenMiddlewareNext = (error?: unknown) => void;
export type ApplicationTokenMiddleware = (req: ApplicationTokenMiddlewareRequest, res: ApplicationTokenMiddlewareResponse, next: ApplicationTokenMiddlewareNext) => Promise<void>;
/**
 * Checks Custd application access tokens offline against the issuer's published
 * RS256 signing keys. Caches JWKS with rotation refetch and unknown-kid cooldown.
 */
export declare class ApplicationTokenVerifier {
    private readonly issuer;
    private readonly audience;
    private readonly environmentId;
    private readonly requiredGroup;
    private readonly leewaySeconds;
    private readonly jwksUrl;
    private readonly keyRefreshIntervalMs;
    private readonly fetchImpl;
    private readonly now;
    private keys;
    private loadedAtMs;
    private attemptedAtMs;
    private lastFetchError;
    private inFlightFetch;
    constructor(config: ApplicationTokenVerifierConfig);
    /**
     * Verifies the token's RS256 signature, issuer, audience, expiry, environment,
     * and audience group, returning the principal it acts for.
     */
    verify(token: string): Promise<ApplicationPrincipal>;
    /** Extracts and verifies a `Bearer <token>` Authorization header. */
    verifyAuthorizationHeader(header: string | null | undefined): Promise<ApplicationPrincipal>;
    /**
     * Express/Connect/Node-HTTP middleware that admits requests carrying a valid
     * `Authorization: Bearer <token>` header and attaches `req.custdPrincipal`.
     * Responds 401 on refusal and 503 when signing keys are unavailable.
     */
    middleware(): ApplicationTokenMiddleware;
    private getSigningKey;
    private refreshKeys;
    private fetchJwks;
    private refusalReason;
}
