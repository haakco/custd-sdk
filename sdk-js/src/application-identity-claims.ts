import { type JsonRecord, requireRecord, requireString } from "./response-validation.js";

/** Scopes an application may request beyond `openid`; each releases the claims named for it. */
export const APPLICATION_IDENTITY_SCOPES = {
  profile: "profile",
  email: "email",
  phone: "phone",
  address: "address",
} as const;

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
] as const;
const addressClaims = ["street_address", "locality", "region", "postal_code", "country", "formatted"] as const;

/** Validates a userinfo response or decoded ID token payload and returns only the standard claims. */
export function parseApplicationIdentityClaims(json: unknown): ApplicationIdentityClaims {
  const record = requireRecord(json, context);
  const claims: ApplicationIdentityClaims = { sub: requireString(record, "sub", context) };
  for (const key of stringClaims) {
    const value = optionalClaim(record, key, "string");
    if (value !== undefined) claims[key] = value;
  }
  const updatedAt = optionalClaim(record, "updated_at", "number");
  if (updatedAt !== undefined) claims.updated_at = updatedAt;
  const emailVerified = optionalClaim(record, "email_verified", "boolean");
  if (emailVerified !== undefined) claims.email_verified = emailVerified;
  const phoneVerified = optionalClaim(record, "phone_number_verified", "boolean");
  if (phoneVerified !== undefined) claims.phone_number_verified = phoneVerified;
  if (record.address !== undefined) {
    const address = requireRecord(record.address, `${context} address`);
    claims.address = {};
    for (const key of addressClaims) {
      const value = optionalClaim(address, key, "string");
      if (value !== undefined) claims.address[key] = value;
    }
  }
  return claims;
}

/**
 * Reads the claims of an ID token the application received directly from the token endpoint. It does
 * not verify the signature: a server that authorizes on the token must verify it with a JWT library.
 */
export function readApplicationIdentityClaims(idToken: string): ApplicationIdentityClaims {
  const payload = idToken.split(".")[1];
  if (!payload) throw new TypeError(`custd: invalid ${context}`);
  const binary = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return parseApplicationIdentityClaims(JSON.parse(new TextDecoder().decode(bytes)));
}

type ClaimType = { string: string; number: number; boolean: boolean };

function optionalClaim<K extends keyof ClaimType>(record: JsonRecord, key: string, type: K): ClaimType[K] | undefined {
  const value = record[key];
  if (value === undefined) return undefined;
  if (typeof value !== type) throw new TypeError(`custd: invalid ${context} ${key}`);
  return value as ClaimType[K];
}
