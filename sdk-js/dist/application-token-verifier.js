import { createHash, createPublicKey, verify as verifySignature } from "node:crypto";
import { secureOrLocalUrl } from "./secure-url.js";
const APPLICATION_ACCESS_TOKEN_PURPOSE = "application_access";
const APPLICATION_PRINCIPAL_KIND = "application";
const APPLICATION_GROUP_PREFIX = "custd-group-";
const APPLICATION_AUDIENCE_SLUG_MAX = 48;
const APPLICATION_TOKEN_MAX_BYTES = 16 * 1024;
const DEFAULT_APPLICATION_TOKEN_LEEWAY_SECONDS = 30;
const MAX_APPLICATION_TOKEN_LEEWAY_SECONDS = 120;
const DEFAULT_APPLICATION_KEYS_INTERVAL_MS = 15 * 60 * 1000;
const MIN_APPLICATION_KEYS_REFETCH_MS = 3 * 1000;
const MAX_JWKS_RESPONSE_BYTES = 1024 * 1024;
export const APPLICATION_TOKEN_ERROR_CODES = {
    refused: "application_token_refused",
    keysUnavailable: "application_token_keys_unavailable",
};
/**
 * Reported when an application access token is not acceptable: malformed,
 * wrongly signed, expired, or issued for another issuer, audience, or
 * environment. Never contains the token.
 */
export class ApplicationTokenRefusedError extends Error {
    constructor(reason) {
        super(`custd: application token refused: ${reason}`);
        this.reason = reason;
        this.name = "ApplicationTokenRefusedError";
        this.code = APPLICATION_TOKEN_ERROR_CODES.refused;
    }
}
/**
 * Reported when the issuer's signing keys could not be read, so the token
 * could not be checked. Never contains the token.
 */
export class ApplicationTokenKeysUnavailableError extends Error {
    constructor(detail, options) {
        super(`custd: application token signing keys unavailable: ${detail}`);
        this.name = "ApplicationTokenKeysUnavailableError";
        this.code = APPLICATION_TOKEN_ERROR_CODES.keysUnavailable;
        this.cause = options?.cause;
    }
}
/** Reports whether the principal holds `permission`. */
export function hasPermission(principal, permission) {
    return permission !== "" && principal.permissions.includes(permission);
}
/** Reports whether the principal holds at least one permission in `permissions`. */
export function hasAnyPermission(principal, ...permissions) {
    return permissions.some((permission) => hasPermission(principal, permission));
}
/** Reports whether the principal holds every permission in `permissions`. */
export function hasAllPermissions(principal, ...permissions) {
    return permissions.every((permission) => hasPermission(principal, permission));
}
/**
 * Derives the group Custd assigns for one environment and audience:
 * `custd-group-<environmentId>-<audienceSlug>`. Audiences longer than 48
 * characters are truncated, trimmed of outer hyphens, and suffixed with the
 * first 8 hex characters of their SHA-256 digest.
 */
export function applicationAudienceGroup(environmentId, audience) {
    let slug = audience;
    if (audience.length > APPLICATION_AUDIENCE_SLUG_MAX) {
        const digest = createHash("sha256").update(audience).digest("hex").slice(0, 8);
        slug = `${audience.slice(0, APPLICATION_AUDIENCE_SLUG_MAX).replace(/^-+|-+$/g, "")}-${digest}`;
    }
    return `${APPLICATION_GROUP_PREFIX}${environmentId.toLowerCase()}-${slug}`;
}
/**
 * Checks Custd application access tokens offline against the issuer's published
 * RS256 signing keys. Caches JWKS with rotation refetch and unknown-kid cooldown.
 */
export class ApplicationTokenVerifier {
    constructor(config) {
        this.keys = null;
        this.loadedAtMs = 0;
        this.attemptedAtMs = Number.NEGATIVE_INFINITY;
        this.lastFetchError = null;
        this.inFlightFetch = null;
        const issuer = config.issuer.trim().replace(/\/+$/, "");
        const audience = config.audience.trim();
        const environmentId = config.environmentId.trim().toLowerCase();
        if (!issuer || !audience || !environmentId) {
            throw new Error("custd: application token verifier requires issuer, audience and environmentId");
        }
        const jwksUrl = (config.jwksUrl ?? "").trim() || `${issuer}/.well-known/jwks.json`;
        if (!secureOrLocalUrl(issuer) || !secureOrLocalUrl(jwksUrl)) {
            throw new Error("custd: issuer and JWKS URL must use https unless they target localhost");
        }
        const leewaySeconds = config.leewaySeconds === undefined || config.leewaySeconds <= 0
            ? DEFAULT_APPLICATION_TOKEN_LEEWAY_SECONDS
            : config.leewaySeconds;
        if (leewaySeconds > MAX_APPLICATION_TOKEN_LEEWAY_SECONDS) {
            throw new Error(`custd: application token leeway must be at most ${MAX_APPLICATION_TOKEN_LEEWAY_SECONDS}s`);
        }
        const refreshInterval = config.keyRefreshIntervalMs === undefined || config.keyRefreshIntervalMs <= 0
            ? DEFAULT_APPLICATION_KEYS_INTERVAL_MS
            : config.keyRefreshIntervalMs;
        this.issuer = issuer;
        this.audience = audience;
        this.environmentId = environmentId;
        this.requiredGroup = applicationAudienceGroup(environmentId, audience);
        this.leewaySeconds = leewaySeconds;
        this.jwksUrl = jwksUrl;
        this.keyRefreshIntervalMs = refreshInterval;
        const fetchFn = config.fetch ?? globalThis.fetch;
        this.fetchImpl = (input, init) => fetchFn(input, init);
        this.now = config.now ?? Date.now;
    }
    /**
     * Verifies the token's RS256 signature, issuer, audience, expiry, environment,
     * and audience group, returning the principal it acts for.
     */
    async verify(token) {
        const { parts, kid } = splitApplicationToken(token);
        const key = await this.getSigningKey(kid);
        verifyRs256(key, parts);
        const claims = decodeClaims(parts[1]);
        const refusal = this.refusalReason(claims);
        if (refusal !== "") {
            throw new ApplicationTokenRefusedError(refusal);
        }
        return buildPrincipal(claims);
    }
    /** Extracts and verifies a `Bearer <token>` Authorization header. */
    async verifyAuthorizationHeader(header) {
        if (!header) {
            throw new ApplicationTokenRefusedError("missing bearer token");
        }
        const space = header.indexOf(" ");
        if (space <= 0) {
            throw new ApplicationTokenRefusedError("missing bearer token");
        }
        const scheme = header.slice(0, space);
        const token = header.slice(space + 1);
        if (scheme.toLowerCase() !== "bearer") {
            throw new ApplicationTokenRefusedError("missing bearer token");
        }
        return this.verify(token);
    }
    /**
     * Express/Connect/Node-HTTP middleware that admits requests carrying a valid
     * `Authorization: Bearer <token>` header and attaches `req.custdPrincipal`.
     * Responds 401 on refusal and 503 when signing keys are unavailable.
     */
    middleware() {
        return async (req, res, next) => {
            const rawHeader = req.headers?.authorization ?? req.headers?.Authorization;
            const header = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
            try {
                req.custdPrincipal = await this.verifyAuthorizationHeader(header);
                next();
            }
            catch (error) {
                if (error instanceof ApplicationTokenKeysUnavailableError) {
                    res.statusCode = 503;
                    res.end?.("Service Unavailable");
                    return;
                }
                res.statusCode = 401;
                res.setHeader?.("WWW-Authenticate", 'Bearer error="invalid_token"');
                res.end?.("Unauthorized");
            }
        };
    }
    async getSigningKey(kid) {
        const nowMs = this.now();
        const known = this.keys?.get(kid);
        const stale = this.keys === null || nowMs - this.loadedAtMs >= this.keyRefreshIntervalMs;
        if (stale || !known) {
            if (this.inFlightFetch) {
                await this.inFlightFetch;
            }
            else if (nowMs - this.attemptedAtMs >= MIN_APPLICATION_KEYS_REFETCH_MS) {
                await this.refreshKeys(nowMs);
            }
        }
        const resolved = this.keys?.get(kid);
        if (resolved) {
            return resolved;
        }
        if (this.lastFetchError) {
            throw this.lastFetchError;
        }
        throw new ApplicationTokenRefusedError("token signing key is not published");
    }
    async refreshKeys(nowMs) {
        if (this.inFlightFetch) {
            return this.inFlightFetch;
        }
        this.attemptedAtMs = nowMs;
        const task = (async () => {
            try {
                const fetched = await this.fetchJwks();
                this.keys = fetched;
                this.loadedAtMs = nowMs;
                this.lastFetchError = null;
            }
            catch (error) {
                this.lastFetchError =
                    error instanceof ApplicationTokenKeysUnavailableError
                        ? error
                        : new ApplicationTokenKeysUnavailableError("failed to fetch JWKS", { cause: error });
            }
            finally {
                this.inFlightFetch = null;
            }
        })();
        this.inFlightFetch = task;
        return task;
    }
    async fetchJwks() {
        let response;
        try {
            response = await this.fetchImpl(this.jwksUrl, {
                method: "GET",
                headers: { Accept: "application/json" },
            });
        }
        catch (error) {
            throw new ApplicationTokenKeysUnavailableError("network error", { cause: error });
        }
        if (response.status !== 200) {
            throw new ApplicationTokenKeysUnavailableError(`JWKS answered HTTP ${response.status}`);
        }
        let text;
        try {
            text = await response.text();
        }
        catch (error) {
            throw new ApplicationTokenKeysUnavailableError("read JWKS body failed", { cause: error });
        }
        if (text.length > MAX_JWKS_RESPONSE_BYTES) {
            throw new ApplicationTokenKeysUnavailableError("JWKS response too large");
        }
        let parsed;
        try {
            parsed = JSON.parse(text);
        }
        catch (error) {
            throw new ApplicationTokenKeysUnavailableError("decode JWKS failed", { cause: error });
        }
        if (!Array.isArray(parsed?.keys)) {
            throw new ApplicationTokenKeysUnavailableError("JWKS has no RSA signing keys");
        }
        const keys = new Map();
        for (const entry of parsed.keys) {
            const converted = toRsaSigningKey(entry);
            if (converted) {
                keys.set(converted.kid, converted.key);
            }
        }
        if (keys.size === 0) {
            throw new ApplicationTokenKeysUnavailableError("JWKS has no RSA signing keys");
        }
        return keys;
    }
    refusalReason(claims) {
        const nowSeconds = this.now() / 1000;
        const ext = claims.ext && typeof claims.ext === "object" && !Array.isArray(claims.ext) ? claims.ext : {};
        const issuer = typeof claims.iss === "string" ? claims.iss.replace(/\/+$/, "") : "";
        if (issuer !== this.issuer) {
            return "issuer mismatch";
        }
        const audiences = normalizeAudiences(claims.aud);
        if (audiences?.length !== 1 || audiences[0] !== this.audience) {
            return "audience mismatch";
        }
        const exp = typeof claims.exp === "number" ? claims.exp : 0;
        if (exp === 0 || nowSeconds > exp + this.leewaySeconds) {
            return "token expired";
        }
        const nbf = typeof claims.nbf === "number" ? claims.nbf : 0;
        if (nbf !== 0 && nowSeconds + this.leewaySeconds < nbf) {
            return "token not yet valid";
        }
        if (ext.principal_kind !== APPLICATION_PRINCIPAL_KIND || ext.token_purpose !== APPLICATION_ACCESS_TOKEN_PURPOSE) {
            return "not an application access token";
        }
        const envId = typeof ext.environment_id === "string" ? ext.environment_id : "";
        if (envId.toLowerCase() !== this.environmentId) {
            return "environment mismatch";
        }
        const groups = toStringArray(ext.groups);
        if (!groups.includes(this.requiredGroup)) {
            return "audience group missing";
        }
        const sub = typeof claims.sub === "string" ? claims.sub : "";
        const principalId = typeof ext.application_principal_id === "string" ? ext.application_principal_id : "";
        const orgId = typeof ext.organisation_id === "string" ? ext.organisation_id : "";
        if (sub === "" || sub !== principalId || orgId === "") {
            return "principal incomplete";
        }
        return "";
    }
}
function splitApplicationToken(token) {
    const trimmed = token.trim();
    if (trimmed === "" || trimmed.length > APPLICATION_TOKEN_MAX_BYTES) {
        throw new ApplicationTokenRefusedError("token is empty or too large");
    }
    const parts = trimmed.split(".");
    if (parts.length !== 3) {
        throw new ApplicationTokenRefusedError("token is not a signed JWT");
    }
    let header;
    try {
        const raw = base64UrlDecode(parts[0]);
        header = JSON.parse(new TextDecoder().decode(raw));
    }
    catch {
        throw new ApplicationTokenRefusedError("token header is malformed");
    }
    if (!header ||
        typeof header !== "object" ||
        header.alg !== "RS256" ||
        typeof header.kid !== "string" ||
        !header.kid) {
        throw new ApplicationTokenRefusedError("token must be RS256 with a key ID");
    }
    return { parts: [parts[0], parts[1], parts[2]], kid: header.kid };
}
function verifyRs256(key, parts) {
    let signature;
    try {
        signature = base64UrlDecode(parts[2]);
    }
    catch {
        throw new ApplicationTokenRefusedError("token signature is malformed");
    }
    const signingInput = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    const ok = verifySignature("RSA-SHA256", signingInput, key, signature);
    if (!ok) {
        throw new ApplicationTokenRefusedError("token signature is invalid");
    }
}
function decodeClaims(payloadSegment) {
    try {
        const raw = base64UrlDecode(payloadSegment);
        const parsed = JSON.parse(new TextDecoder().decode(raw));
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            throw new Error("not an object");
        }
        return parsed;
    }
    catch {
        throw new ApplicationTokenRefusedError("token claims are malformed");
    }
}
function toRsaSigningKey(jwk) {
    if (!jwk || typeof jwk !== "object")
        return null;
    if (jwk.kty !== "RSA" || typeof jwk.kid !== "string" || jwk.kid === "")
        return null;
    if (jwk.use !== undefined && jwk.use !== "" && jwk.use !== "sig")
        return null;
    if (typeof jwk.n !== "string" || typeof jwk.e !== "string")
        return null;
    try {
        const modulus = base64UrlDecode(jwk.n);
        const exponent = base64UrlDecode(jwk.e);
        if (modulus.byteLength < 256 || exponent.byteLength === 0 || exponent.byteLength > 4) {
            return null;
        }
        const key = createPublicKey({
            key: { kty: "RSA", n: jwk.n, e: jwk.e },
            format: "jwk",
        });
        return { kid: jwk.kid, key };
    }
    catch {
        return null;
    }
}
function normalizeAudiences(raw) {
    if (typeof raw === "string") {
        return [raw];
    }
    if (Array.isArray(raw) && raw.every((item) => typeof item === "string")) {
        return raw;
    }
    return null;
}
function toStringArray(raw) {
    if (!Array.isArray(raw))
        return [];
    return raw.filter((item) => typeof item === "string");
}
function buildPrincipal(claims) {
    const ext = (claims.ext ?? {});
    const topAmr = toStringArray(claims.amr);
    const amr = topAmr.length > 0 ? topAmr : toStringArray(ext.amr);
    const extRole = typeof ext.application_role === "string" ? ext.application_role : "";
    let roles = toStringArray(ext.application_roles);
    if (roles.length === 0) {
        roles = toStringArray(claims.application_roles);
    }
    if (roles.length === 0 && extRole !== "") {
        roles = [extRole];
    }
    let permissions = toStringArray(ext.permissions);
    if (permissions.length === 0) {
        permissions = toStringArray(claims.permissions);
    }
    const acr = typeof claims.acr === "string" && claims.acr !== "" ? claims.acr : typeof ext.acr === "string" ? ext.acr : "";
    const topAuthTime = typeof claims.auth_time === "number" ? claims.auth_time : 0;
    const extAuthTime = typeof ext.auth_time === "number" ? ext.auth_time : 0;
    const authTimeUnix = topAuthTime > 0 ? topAuthTime : extAuthTime;
    const authTime = authTimeUnix > 0 ? new Date(authTimeUnix * 1000) : null;
    const exp = typeof claims.exp === "number" ? claims.exp : 0;
    return {
        subject: typeof claims.sub === "string" ? claims.sub : "",
        environmentId: typeof ext.environment_id === "string" ? ext.environment_id : "",
        organisationId: typeof ext.organisation_id === "string" ? ext.organisation_id : "",
        role: extRole,
        roles: [...roles],
        permissions: [...permissions],
        acr,
        authTime,
        amr: [...amr],
        groups: [...toStringArray(ext.groups)],
        expiresAt: new Date(exp * 1000),
    };
}
function base64UrlDecode(segment) {
    if (!/^[A-Za-z0-9_-]*$/.test(segment)) {
        throw new Error("invalid base64url");
    }
    const padded = segment.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (segment.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}
