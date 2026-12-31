/** Verification status values for contact points (email addresses and phone numbers). */
export const CUSTD_CONTACT_VERIFICATION_STATUSES = ["verified", "unverified", "pending"] as const;

export type ContactVerificationStatus = (typeof CUSTD_CONTACT_VERIFICATION_STATUSES)[number];

export const CUSTD_CONTACT_VERIFICATION_METHODS = [
  "email_link",
  "email_code",
  "sms_code",
  "voice_code",
  "whatsapp_code",
  "provider_asserted",
  "oidc",
  "admin",
] as const;

export type ContactVerificationMethod = (typeof CUSTD_CONTACT_VERIFICATION_METHODS)[number] | (string & {});

export type ContactPhoneNumberType =
  | "mobile"
  | "fixed_line"
  | "fixed_line_or_mobile"
  | "toll_free"
  | "premium_rate"
  | "shared_cost"
  | "voip"
  | "personal_number"
  | "pager"
  | "uan"
  | "voicemail"
  | "unknown"
  | (string & {});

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

export const CUSTD_PHONE_NORMALIZATION_STATUSES = ["e164", "needs_server_parsing", "invalid"] as const;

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

export const CUSTD_CONTACT_BADGE_LABELS: Readonly<Record<ContactVerificationStatus | "primary", string>> = {
  verified: "Verified",
  unverified: "Unverified",
  pending: "Pending verification",
  primary: "Primary",
};

const ISO_REGION_PATTERN = /^[A-Z]{2}$/;
const INVISIBLE_FORMAT_CHARS_PATTERN = /\p{Cf}+/gu;
const FULLWIDTH_DIGIT_OR_PLUS_PATTERN = /[＋０-９]/g;
const UNICODE_DASH_PATTERN = /[\u2010-\u2015\u2212\uFF0D]/g;
const ALLOWED_PHONE_CHARS_PATTERN = /^\+?[\d\s().\-/]+$/;
const E164_PATTERN = /^\+[1-9]\d{6,14}$/;
const OPTIONAL_TRUNK_ZERO_PATTERN = /^(\+[1-9]\d{0,2})[\s.\-/]*\(0\)[\s.\-/]*/;
const PRESERVE_TRUNK_ZERO_CALLING_CODES = new Set(["+39"]);
const MIN_SERVER_PARSE_DIGITS = 4;

const PHONE_REGION_METADATA: Readonly<Record<string, ContactPhoneRegionMetadata>> = {
  AE: {
    region: "AE",
    callingCode: "971",
    nationalPrefix: "0",
    stripNationalPrefix: true,
    exampleInternational: "+971 50 123 4567",
    exampleNational: "050 123 4567",
  },
  AT: {
    region: "AT",
    callingCode: "43",
    nationalPrefix: "0",
    stripNationalPrefix: true,
    exampleInternational: "+43 664 1234567",
    exampleNational: "0664 1234567",
  },
  AU: {
    region: "AU",
    callingCode: "61",
    nationalPrefix: "0",
    stripNationalPrefix: true,
    exampleInternational: "+61 412 345 678",
    exampleNational: "0412 345 678",
  },
  BE: {
    region: "BE",
    callingCode: "32",
    nationalPrefix: "0",
    stripNationalPrefix: true,
    exampleInternational: "+32 470 12 34 56",
    exampleNational: "0470 12 34 56",
  },
  BR: {
    region: "BR",
    callingCode: "55",
    nationalPrefix: "0",
    stripNationalPrefix: true,
    exampleInternational: "+55 11 91234-5678",
    exampleNational: "(11) 91234-5678",
  },
  BW: {
    region: "BW",
    callingCode: "267",
    nationalPrefix: "",
    stripNationalPrefix: false,
    exampleInternational: "+267 71 123 456",
    exampleNational: "71 123 456",
  },
  CA: {
    region: "CA",
    callingCode: "1",
    nationalPrefix: "",
    stripNationalPrefix: false,
    exampleInternational: "+1 416 555 0100",
    exampleNational: "(416) 555-0100",
  },
  CH: {
    region: "CH",
    callingCode: "41",
    nationalPrefix: "0",
    stripNationalPrefix: true,
    exampleInternational: "+41 79 123 45 67",
    exampleNational: "079 123 45 67",
  },
  DE: {
    region: "DE",
    callingCode: "49",
    nationalPrefix: "0",
    stripNationalPrefix: true,
    exampleInternational: "+49 151 23456789",
    exampleNational: "0151 23456789",
  },
  DK: {
    region: "DK",
    callingCode: "45",
    nationalPrefix: "",
    stripNationalPrefix: false,
    exampleInternational: "+45 20 12 34 56",
    exampleNational: "20 12 34 56",
  },
  ES: {
    region: "ES",
    callingCode: "34",
    nationalPrefix: "",
    stripNationalPrefix: false,
    exampleInternational: "+34 612 34 56 78",
    exampleNational: "612 34 56 78",
  },
  FI: {
    region: "FI",
    callingCode: "358",
    nationalPrefix: "0",
    stripNationalPrefix: true,
    exampleInternational: "+358 40 1234567",
    exampleNational: "040 1234567",
  },
  FR: {
    region: "FR",
    callingCode: "33",
    nationalPrefix: "0",
    stripNationalPrefix: true,
    exampleInternational: "+33 6 12 34 56 78",
    exampleNational: "06 12 34 56 78",
  },
  GB: {
    region: "GB",
    callingCode: "44",
    nationalPrefix: "0",
    stripNationalPrefix: true,
    exampleInternational: "+44 7700 900123",
    exampleNational: "07700 900123",
  },
  IE: {
    region: "IE",
    callingCode: "353",
    nationalPrefix: "0",
    stripNationalPrefix: true,
    exampleInternational: "+353 85 123 4567",
    exampleNational: "085 123 4567",
  },
  IL: {
    region: "IL",
    callingCode: "972",
    nationalPrefix: "0",
    stripNationalPrefix: true,
    exampleInternational: "+972 50 123 4567",
    exampleNational: "050-123-4567",
  },
  IN: {
    region: "IN",
    callingCode: "91",
    nationalPrefix: "0",
    stripNationalPrefix: true,
    exampleInternational: "+91 98765 43210",
    exampleNational: "098765 43210",
  },
  IT: {
    region: "IT",
    callingCode: "39",
    nationalPrefix: "0",
    stripNationalPrefix: false,
    exampleInternational: "+39 06 1234 5678",
    exampleNational: "06 1234 5678",
  },
  JP: {
    region: "JP",
    callingCode: "81",
    nationalPrefix: "0",
    stripNationalPrefix: true,
    exampleInternational: "+81 90 1234 5678",
    exampleNational: "090-1234-5678",
  },
  KE: {
    region: "KE",
    callingCode: "254",
    nationalPrefix: "0",
    stripNationalPrefix: true,
    exampleInternational: "+254 712 345678",
    exampleNational: "0712 345678",
  },
  KR: {
    region: "KR",
    callingCode: "82",
    nationalPrefix: "0",
    stripNationalPrefix: true,
    exampleInternational: "+82 10 1234 5678",
    exampleNational: "010-1234-5678",
  },
  MX: {
    region: "MX",
    callingCode: "52",
    nationalPrefix: "",
    stripNationalPrefix: false,
    exampleInternational: "+52 55 1234 5678",
    exampleNational: "55 1234 5678",
  },
  NA: {
    region: "NA",
    callingCode: "264",
    nationalPrefix: "0",
    stripNationalPrefix: true,
    exampleInternational: "+264 81 123 4567",
    exampleNational: "081 123 4567",
  },
  NG: {
    region: "NG",
    callingCode: "234",
    nationalPrefix: "0",
    stripNationalPrefix: true,
    exampleInternational: "+234 802 123 4567",
    exampleNational: "0802 123 4567",
  },
  NL: {
    region: "NL",
    callingCode: "31",
    nationalPrefix: "0",
    stripNationalPrefix: true,
    exampleInternational: "+31 6 12345678",
    exampleNational: "06 12345678",
  },
  NO: {
    region: "NO",
    callingCode: "47",
    nationalPrefix: "",
    stripNationalPrefix: false,
    exampleInternational: "+47 412 34 567",
    exampleNational: "412 34 567",
  },
  NZ: {
    region: "NZ",
    callingCode: "64",
    nationalPrefix: "0",
    stripNationalPrefix: true,
    exampleInternational: "+64 21 123 4567",
    exampleNational: "021 123 4567",
  },
  PL: {
    region: "PL",
    callingCode: "48",
    nationalPrefix: "",
    stripNationalPrefix: false,
    exampleInternational: "+48 512 345 678",
    exampleNational: "512 345 678",
  },
  PT: {
    region: "PT",
    callingCode: "351",
    nationalPrefix: "",
    stripNationalPrefix: false,
    exampleInternational: "+351 912 345 678",
    exampleNational: "912 345 678",
  },
  SE: {
    region: "SE",
    callingCode: "46",
    nationalPrefix: "0",
    stripNationalPrefix: true,
    exampleInternational: "+46 70 123 45 67",
    exampleNational: "070-123 45 67",
  },
  SG: {
    region: "SG",
    callingCode: "65",
    nationalPrefix: "",
    stripNationalPrefix: false,
    exampleInternational: "+65 8123 4567",
    exampleNational: "8123 4567",
  },
  US: {
    region: "US",
    callingCode: "1",
    nationalPrefix: "",
    stripNationalPrefix: false,
    exampleInternational: "+1 415 555 0100",
    exampleNational: "(415) 555-0100",
  },
  ZA: {
    region: "ZA",
    callingCode: "27",
    nationalPrefix: "0",
    stripNationalPrefix: true,
    exampleInternational: "+27 82 123 4567",
    exampleNational: "082 123 4567",
  },
};

/** Removes Unicode invisible formatting characters (General Category `Cf`, such as ZWSP, BOM, and bidi marks). */
export function stripInvisibleFormatChars(value: string): string {
  return value.replace(INVISIBLE_FORMAT_CHARS_PATTERN, "");
}

/** Strips invisible Unicode format characters (`Cf`) and trims surrounding whitespace from an email address. */
export function normalizeEmailInput(value: string): string {
  return stripInvisibleFormatChars(value).trim();
}

/** Normalizes a candidate ISO 3166-1 alpha-2 region code (e.g. `"za"` -> `"ZA"`), or returns `null` if invalid. */
export function normalizeRegionCode(region?: string): string | null {
  if (!region) return null;
  const normalized = stripInvisibleFormatChars(region).trim().toUpperCase();
  return ISO_REGION_PATTERN.test(normalized) ? normalized : null;
}

/** Returns built-in formatting and calling-code metadata for an ISO 3166-1 alpha-2 region, if known. */
export function getPhoneRegionMetadata(region?: string): ContactPhoneRegionMetadata | null {
  const code = normalizeRegionCode(region);
  if (!code) return null;
  return PHONE_REGION_METADATA[code] ?? null;
}

/** Builds accessible formatting guidance for international `+...` or region-specific national phone entry. */
export function formatPhoneGuidance(defaultRegion?: string): string {
  const code = normalizeRegionCode(defaultRegion);
  if (!code) {
    return "Include the country code starting with + (e.g. +27 82 123 4567).";
  }
  const metadata = PHONE_REGION_METADATA[code];
  if (metadata) {
    return `Enter an international number (e.g. ${metadata.exampleInternational}) or a ${metadata.region} national number (e.g. ${metadata.exampleNational}).`;
  }
  return `Enter an international number starting with + and country code, or a ${code} national number.`;
}

/** Returns a concise example placeholder matching `defaultRegion`, or an international example when omitted. */
export function formatPhonePlaceholder(defaultRegion?: string): string {
  const metadata = getPhoneRegionMetadata(defaultRegion);
  return metadata ? metadata.exampleInternational : "+27 82 123 4567";
}

function normalizeFullwidthPhoneChars(value: string): string {
  return value.replace(FULLWIDTH_DIGIT_OR_PLUS_PATTERN, (char) =>
    char === "＋" ? "+" : String.fromCharCode(char.charCodeAt(0) - 0xfee0),
  );
}

function normalizeUnicodeDashes(value: string): string {
  return value.replace(UNICODE_DASH_PATTERN, "-");
}

function stripOptionalInternationalTrunkZero(intl: string): string {
  return intl.replace(OPTIONAL_TRUNK_ZERO_PATTERN, (_match, callingCode: string) =>
    PRESERVE_TRUNK_ZERO_CALLING_CODES.has(callingCode) ? `${callingCode}0` : callingCode,
  );
}

function digitsOnly(value: string): string {
  return value.replace(/\D+/g, "");
}

function toValidE164(candidate: string): string | null {
  return E164_PATTERN.test(candidate) ? candidate : null;
}

function buildNormalizedPhoneResult(
  cleaned: string,
  region: string | null,
  e164: string | null,
  needsServerParsing = false,
): NormalizedPhoneInput {
  if (e164 !== null) {
    return {
      cleaned,
      e164,
      region,
      isValidE164: true,
      needsServerParsing: false,
      canSubmit: true,
      submitValue: e164,
      status: "e164",
    };
  }
  if (needsServerParsing) {
    return {
      cleaned,
      e164: null,
      region,
      isValidE164: false,
      needsServerParsing: true,
      canSubmit: true,
      submitValue: cleaned,
      status: "needs_server_parsing",
    };
  }
  return {
    cleaned,
    e164: null,
    region,
    isValidE164: false,
    needsServerParsing: false,
    canSubmit: false,
    submitValue: null,
    status: "invalid",
  };
}

function normalizeNationalDigits(digits: string, metadata: ContactPhoneRegionMetadata): string | null {
  if (metadata.callingCode === "1") {
    if (digits.length === 11 && digits.startsWith("1")) return toValidE164(`+${digits}`);
    if (digits.length === 10) return toValidE164(`+1${digits}`);
    return null;
  }

  if (metadata.nationalPrefix !== "" && digits.startsWith(metadata.nationalPrefix)) {
    const subscriber = metadata.stripNationalPrefix ? digits.slice(metadata.nationalPrefix.length) : digits;
    if (subscriber.length < 6) return null;
    return toValidE164(`+${metadata.callingCode}${subscriber}`);
  }

  if (digits.startsWith(metadata.callingCode) && digits.length >= metadata.callingCode.length + 8) {
    return toValidE164(`+${digits}`);
  }

  if (digits.length < 6) return null;
  return toValidE164(`+${metadata.callingCode}${digits}`);
}

/**
 * Cleans a raw phone input (removing Unicode `Cf` format chars, normalizing fullwidth digits/plus and
 * Unicode dash variants, and trimming surrounding whitespace) and attempts deterministic E.164
 * normalization using either an explicit international prefix (`+` or `00`) or `defaultRegion`
 * (ISO 3166-1 alpha-2). When `defaultRegion` is a valid ISO code outside the built-in metadata table,
 * national inputs keep `cleaned` intact with `needsServerParsing: true` and `canSubmit: true` so
 * callers defer authoritative parsing to the server instead of falsely blocking submission.
 */
export function normalizePhoneInput(value: string, defaultRegion?: string): NormalizedPhoneInput {
  const region = normalizeRegionCode(defaultRegion);
  const cleaned = normalizeUnicodeDashes(normalizeFullwidthPhoneChars(stripInvisibleFormatChars(value))).trim();

  if (cleaned === "" || !ALLOWED_PHONE_CHARS_PATTERN.test(cleaned)) {
    return buildNormalizedPhoneResult(cleaned, region, null);
  }

  if (cleaned.startsWith("+")) {
    const withoutTrunkZero = stripOptionalInternationalTrunkZero(cleaned);
    const e164 = toValidE164(`+${digitsOnly(withoutTrunkZero)}`);
    return buildNormalizedPhoneResult(cleaned, region, e164);
  }

  const digits = digitsOnly(cleaned);
  if (digits.startsWith("00") && digits.length >= 9) {
    const intl = stripOptionalInternationalTrunkZero(`+${cleaned.replace(/^00[\s.\-/]*/, "")}`);
    const e164 = toValidE164(`+${digitsOnly(intl)}`);
    return buildNormalizedPhoneResult(cleaned, region, e164);
  }

  if (!region) {
    return buildNormalizedPhoneResult(cleaned, null, null);
  }

  const metadata = PHONE_REGION_METADATA[region];
  if (!metadata) {
    return buildNormalizedPhoneResult(cleaned, region, null, digits.length >= MIN_SERVER_PARSE_DIGITS);
  }

  const e164 = normalizeNationalDigits(digits, metadata);
  return buildNormalizedPhoneResult(cleaned, region, e164);
}

/** Derives the canonical verification badge state from explicit status or boolean flags. */
export function resolveContactVerificationStatus(input: {
  status?: ContactVerificationStatus;
  verified?: boolean;
  pending?: boolean;
}): ContactVerificationStatus {
  if (input.status) return input.status;
  if (input.verified) return "verified";
  if (input.pending) return "pending";
  return "unverified";
}
