/** Verification status values for contact points (email addresses and phone numbers). */
export declare const CUSTD_CONTACT_VERIFICATION_STATUSES: readonly ["verified", "unverified", "pending"];
export type ContactVerificationStatus = (typeof CUSTD_CONTACT_VERIFICATION_STATUSES)[number];
export declare const CUSTD_CONTACT_VERIFICATION_METHODS: readonly ["email_link", "email_code", "sms_code", "voice_code", "whatsapp_code", "provider_asserted", "oidc", "admin"];
export type ContactVerificationMethod = (typeof CUSTD_CONTACT_VERIFICATION_METHODS)[number] | (string & {});
export type ContactPhoneNumberType = "mobile" | "fixed_line" | "fixed_line_or_mobile" | "toll_free" | "premium_rate" | "shared_cost" | "voip" | "personal_number" | "pager" | "uan" | "voicemail" | "unknown" | (string & {});
/** A multi-contact email address attached to an account or profile. */
export type ContactEmailPoint = {
    id: string;
    email: string;
    isPrimary: boolean;
    verified: boolean;
    pendingVerification?: boolean;
    verifiedAt?: string | null;
    verificationMethod?: ContactVerificationMethod | null;
    label?: string | null;
    createdAt?: string;
    updatedAt?: string;
};
/** A multi-contact phone number with server-derived formatted representations. */
export type ContactPhonePoint = {
    id: string;
    e164: string;
    epp?: string;
    international?: string;
    national?: string;
    regionCode?: string;
    numberType?: ContactPhoneNumberType;
    isPrimary: boolean;
    verified: boolean;
    pendingVerification?: boolean;
    verifiedAt?: string | null;
    verificationMethod?: ContactVerificationMethod | null;
    label?: string | null;
    createdAt?: string;
    updatedAt?: string;
};
export type ContactPhoneRegionMetadata = {
    region: string;
    callingCode: string;
    nationalPrefix: string;
    stripNationalPrefix: boolean;
    exampleInternational: string;
    exampleNational: string;
};
export declare const CUSTD_PHONE_NORMALIZATION_STATUSES: readonly ["e164", "needs_server_parsing", "invalid"];
export type PhoneNormalizationStatus = (typeof CUSTD_PHONE_NORMALIZATION_STATUSES)[number];
export type NormalizedPhoneInput = {
    /**
     * Input trimmed of surrounding whitespace and Unicode invisible format characters (`Cf`),
     * with fullwidth digits/plus and Unicode dash variants normalized.
     */
    cleaned: string;
    /** Normalized E.164 value (e.g. `"+27821234567"`) when determinable locally, otherwise `null`. */
    e164: string | null;
    /** Validated uppercase ISO 3166-1 alpha-2 region code applied, if any. */
    region: string | null;
    /** True when `e164` satisfies ITU-T E.164 structural bounds (`+` followed by 7–15 digits). */
    isValidE164: boolean;
    /**
     * True when `cleaned` is a national phone candidate for a valid ISO 3166-1 alpha-2 `region`
     * outside the local metadata table, so callers should submit `cleaned` with `region` for
     * authoritative server-side parsing instead of blocking client-side.
     */
    needsServerParsing: boolean;
    /** True when the input is locally normalized to E.164 or deferred to server-side parsing. */
    canSubmit: boolean;
    /**
     * Value to send as `AddContactPhoneRequest.phone`: `e164` when normalized locally, `cleaned`
     * when `needsServerParsing` is true, or `null` when locally invalid.
     */
    submitValue: string | null;
    /** Structured outcome of local phone normalization (`"e164" | "needs_server_parsing" | "invalid"`). */
    status: PhoneNormalizationStatus;
};
export declare const CUSTD_CONTACT_BADGE_LABELS: Readonly<Record<ContactVerificationStatus | "primary", string>>;
/** Removes Unicode invisible formatting characters (General Category `Cf`, such as ZWSP, BOM, and bidi marks). */
export declare function stripInvisibleFormatChars(value: string): string;
/** Strips invisible Unicode format characters (`Cf`) and trims surrounding whitespace from an email address. */
export declare function normalizeEmailInput(value: string): string;
/** Normalizes a candidate ISO 3166-1 alpha-2 region code (e.g. `"za"` -> `"ZA"`), or returns `null` if invalid. */
export declare function normalizeRegionCode(region?: string): string | null;
/** Returns built-in formatting and calling-code metadata for an ISO 3166-1 alpha-2 region, if known. */
export declare function getPhoneRegionMetadata(region?: string): ContactPhoneRegionMetadata | null;
/** Builds accessible formatting guidance for international `+...` or region-specific national phone entry. */
export declare function formatPhoneGuidance(defaultRegion?: string): string;
/** Returns a concise example placeholder matching `defaultRegion`, or an international example when omitted. */
export declare function formatPhonePlaceholder(defaultRegion?: string): string;
/**
 * Cleans a raw phone input (removing Unicode `Cf` format chars, normalizing fullwidth digits/plus and
 * Unicode dash variants, and trimming surrounding whitespace) and attempts deterministic E.164
 * normalization using either an explicit international prefix (`+` or `00`) or `defaultRegion`
 * (ISO 3166-1 alpha-2). When `defaultRegion` is a valid ISO code outside the built-in metadata table,
 * national inputs keep `cleaned` intact with `needsServerParsing: true` and `canSubmit: true` so
 * callers defer authoritative parsing to the server instead of falsely blocking submission.
 */
export declare function normalizePhoneInput(value: string, defaultRegion?: string): NormalizedPhoneInput;
/** Derives the canonical verification badge state from explicit status or boolean flags. */
export declare function resolveContactVerificationStatus(input: {
    status?: ContactVerificationStatus;
    verified?: boolean;
    pending?: boolean;
}): ContactVerificationStatus;
