import { requireRecord, requireString } from "./response-validation.js";
/** Scopes an application may request beyond `openid`; each releases the claims named for it. */
export const APPLICATION_IDENTITY_SCOPES = {
    profile: "profile",
    email: "email",
    phone: "phone",
    address: "address",
};
const context = "application identity claims";
const stringClaims = [
    "name",
    "given_name",
    "family_name",
    "picture",
    "locale",
    "zoneinfo",
    "email",
    "phone_number",
];
const addressClaims = ["street_address", "locality", "region", "postal_code", "country", "formatted"];
/** Validates a userinfo response or decoded ID token payload and returns only the standard claims. */
export function parseApplicationIdentityClaims(json) {
    const record = requireRecord(json, context);
    const claims = { sub: requireString(record, "sub", context) };
    for (const key of stringClaims) {
        const value = optionalClaim(record, key, "string");
        if (value !== undefined)
            claims[key] = value;
    }
    const updatedAt = optionalClaim(record, "updated_at", "number");
    if (updatedAt !== undefined)
        claims.updated_at = updatedAt;
    const emailVerified = optionalClaim(record, "email_verified", "boolean");
    if (emailVerified !== undefined)
        claims.email_verified = emailVerified;
    const phoneVerified = optionalClaim(record, "phone_number_verified", "boolean");
    if (phoneVerified !== undefined)
        claims.phone_number_verified = phoneVerified;
    if (record.address !== undefined) {
        const address = requireRecord(record.address, `${context} address`);
        claims.address = {};
        for (const key of addressClaims) {
            const value = optionalClaim(address, key, "string");
            if (value !== undefined)
                claims.address[key] = value;
        }
    }
    return claims;
}
/**
 * Reads the claims of an ID token the application received directly from the token endpoint. It does
 * not verify the signature: a server that authorizes on the token must verify it with a JWT library.
 */
export function readApplicationIdentityClaims(idToken) {
    const payload = idToken.split(".")[1];
    if (!payload)
        throw new TypeError(`custd: invalid ${context}`);
    const binary = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return parseApplicationIdentityClaims(JSON.parse(new TextDecoder().decode(bytes)));
}
function optionalClaim(record, key, type) {
    const value = record[key];
    if (value === undefined)
        return undefined;
    if (typeof value !== type)
        throw new TypeError(`custd: invalid ${context} ${key}`);
    return value;
}
