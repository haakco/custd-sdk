import { describe, expect, it } from "vitest";
import {
  type ContactVerificationMethod,
  CUSTD_CONTACT_VERIFICATION_METHODS,
  formatPhoneGuidance,
  formatPhonePlaceholder,
  getPhoneRegionMetadata,
  normalizeEmailInput,
  normalizePhoneInput,
  normalizeRegionCode,
  resolveContactVerificationStatus,
  stripInvisibleFormatChars,
} from "./index.js";

describe("contact-points helpers", () => {
  it("strips Unicode Cf invisible formatting characters and trims email input", () => {
    const dirty = "  \uFEFF\u200Bada\u200C.\u200Dlovelace\u2060@\u200Eexample\u00AD.com\u202A  \n";
    expect(stripInvisibleFormatChars(dirty)).toBe("  ada.lovelace@example.com  \n");
    expect(normalizeEmailInput(dirty)).toBe("ada.lovelace@example.com");
  });

  it("normalizes valid ISO 3166-1 alpha-2 region codes and rejects invalid codes", () => {
    expect(normalizeRegionCode("za")).toBe("ZA");
    expect(normalizeRegionCode("  us\u200B ")).toBe("US");
    expect(normalizeRegionCode("ZAF")).toBeNull();
    expect(normalizeRegionCode("1A")).toBeNull();
    expect(normalizeRegionCode("")).toBeNull();
    expect(normalizeRegionCode(undefined)).toBeNull();
  });

  it("formats region-aware phone guidance and placeholders", () => {
    expect(formatPhoneGuidance("ZA")).toContain("+27 82 123 4567");
    expect(formatPhoneGuidance("ZA")).toContain("082 123 4567");
    expect(formatPhoneGuidance("us")).toContain("+1 415 555 0100");
    expect(formatPhoneGuidance("us")).toContain("(415) 555-0100");
    expect(formatPhoneGuidance("IS")).toBe(
      "Enter an international number starting with + and country code, or a IS national number.",
    );
    expect(formatPhoneGuidance()).toContain("starting with +");

    expect(formatPhonePlaceholder("US")).toBe("+1 415 555 0100");
    expect(formatPhonePlaceholder("ZA")).toBe("+27 82 123 4567");
    expect(formatPhonePlaceholder("IS")).toBe("+27 82 123 4567");
    expect(getPhoneRegionMetadata("ZA")?.callingCode).toBe("27");
    expect(getPhoneRegionMetadata("IS")).toBeNull();
  });

  it("normalizes international, IDD, national, fullwidth, Unicode dash, and dirty phone inputs into E.164", () => {
    expect(normalizePhoneInput("+27 82 123 4567")).toEqual({
      cleaned: "+27 82 123 4567",
      e164: "+27821234567",
      region: null,
      isValidE164: true,
      needsServerParsing: false,
      canSubmit: true,
      submitValue: "+27821234567",
      status: "e164",
    });

    expect(normalizePhoneInput("+27 (0) 82 123 4567")).toEqual({
      cleaned: "+27 (0) 82 123 4567",
      e164: "+27821234567",
      region: null,
      isValidE164: true,
      needsServerParsing: false,
      canSubmit: true,
      submitValue: "+27821234567",
      status: "e164",
    });

    // Unicode hyphen/dash variants (U+2010..U+2015, U+2212) normalize to ASCII '-' before validation.
    for (const dash of ["\u2010", "\u2011", "\u2012", "\u2013", "\u2014", "\u2015", "\u2212"]) {
      expect(normalizePhoneInput(`+27 ${dash} 82 123 4567`)).toEqual({
        cleaned: "+27 - 82 123 4567",
        e164: "+27821234567",
        region: null,
        isValidE164: true,
        needsServerParsing: false,
        canSubmit: true,
        submitValue: "+27821234567",
        status: "e164",
      });
    }

    expect(normalizePhoneInput("082 123 4567", "ZA")).toEqual({
      cleaned: "082 123 4567",
      e164: "+27821234567",
      region: "ZA",
      isValidE164: true,
      needsServerParsing: false,
      canSubmit: true,
      submitValue: "+27821234567",
      status: "e164",
    });

    expect(normalizePhoneInput("(415) 555-0100", "US")).toEqual({
      cleaned: "(415) 555-0100",
      e164: "+14155550100",
      region: "US",
      isValidE164: true,
      needsServerParsing: false,
      canSubmit: true,
      submitValue: "+14155550100",
      status: "e164",
    });

    expect(normalizePhoneInput("1-415-555-0100", "US")).toEqual({
      cleaned: "1-415-555-0100",
      e164: "+14155550100",
      region: "US",
      isValidE164: true,
      needsServerParsing: false,
      canSubmit: true,
      submitValue: "+14155550100",
      status: "e164",
    });

    // Italian fixed-line numbers retain their leading trunk zero in E.164 (both national and +39 (0)... / 0039 (0)...).
    expect(normalizePhoneInput("06 1234 5678", "IT")).toEqual({
      cleaned: "06 1234 5678",
      e164: "+390612345678",
      region: "IT",
      isValidE164: true,
      needsServerParsing: false,
      canSubmit: true,
      submitValue: "+390612345678",
      status: "e164",
    });

    expect(normalizePhoneInput("+39 (0)6 1234 5678")).toEqual({
      cleaned: "+39 (0)6 1234 5678",
      e164: "+390612345678",
      region: null,
      isValidE164: true,
      needsServerParsing: false,
      canSubmit: true,
      submitValue: "+390612345678",
      status: "e164",
    });

    expect(normalizePhoneInput("0039 (0)6 1234 5678")).toEqual({
      cleaned: "0039 (0)6 1234 5678",
      e164: "+390612345678",
      region: null,
      isValidE164: true,
      needsServerParsing: false,
      canSubmit: true,
      submitValue: "+390612345678",
      status: "e164",
    });

    expect(normalizePhoneInput("0044 7700 900123", "ZA")).toEqual({
      cleaned: "0044 7700 900123",
      e164: "+447700900123",
      region: "ZA",
      isValidE164: true,
      needsServerParsing: false,
      canSubmit: true,
      submitValue: "+447700900123",
      status: "e164",
    });

    expect(normalizePhoneInput("\u200B ＋２７ ８２ １２３ ４５６７ \u200F", "za")).toEqual({
      cleaned: "+27 82 123 4567",
      e164: "+27821234567",
      region: "ZA",
      isValidE164: true,
      needsServerParsing: false,
      canSubmit: true,
      submitValue: "+27821234567",
      status: "e164",
    });
  });

  it("defers national numbers in unmapped valid ISO regions to server-side parsing without blocking", () => {
    for (const [raw, region] of [
      ["077 123 4567", "ZW"],
      ["097 123 4567", "ZM"],
      ["691 234 5678", "GR"],
      ["082 123 4567", "IS"],
    ] as const) {
      expect(normalizePhoneInput(raw, region)).toEqual({
        cleaned: raw,
        e164: null,
        region,
        isValidE164: false,
        needsServerParsing: true,
        canSubmit: true,
        submitValue: raw,
        status: "needs_server_parsing",
      });
    }

    // Explicit international numbers still normalize to E.164 even with an unmapped defaultRegion.
    expect(normalizePhoneInput("+263 77 123 4567", "ZW")).toEqual({
      cleaned: "+263 77 123 4567",
      e164: "+263771234567",
      region: "ZW",
      isValidE164: true,
      needsServerParsing: false,
      canSubmit: true,
      submitValue: "+263771234567",
      status: "e164",
    });

    // Non-phone text or empty/too-short input is still rejected even in an unmapped region.
    expect(normalizePhoneInput("call 077 123 4567", "ZW")).toEqual({
      cleaned: "call 077 123 4567",
      e164: null,
      region: "ZW",
      isValidE164: false,
      needsServerParsing: false,
      canSubmit: false,
      submitValue: null,
      status: "invalid",
    });

    expect(normalizePhoneInput("---", "ZW")).toEqual({
      cleaned: "---",
      e164: null,
      region: "ZW",
      isValidE164: false,
      needsServerParsing: false,
      canSubmit: false,
      submitValue: null,
      status: "invalid",
    });
  });

  it("keeps cleaned text and marks incomplete, regionless, or non-numeric inputs as invalid", () => {
    expect(normalizePhoneInput("082 123 4567")).toEqual({
      cleaned: "082 123 4567",
      e164: null,
      region: null,
      isValidE164: false,
      needsServerParsing: false,
      canSubmit: false,
      submitValue: null,
      status: "invalid",
    });

    expect(normalizePhoneInput("123", "ZA")).toEqual({
      cleaned: "123",
      e164: null,
      region: "ZA",
      isValidE164: false,
      needsServerParsing: false,
      canSubmit: false,
      submitValue: null,
      status: "invalid",
    });

    expect(normalizePhoneInput("call +27821234567", "ZA")).toEqual({
      cleaned: "call +27821234567",
      e164: null,
      region: "ZA",
      isValidE164: false,
      needsServerParsing: false,
      canSubmit: false,
      submitValue: null,
      status: "invalid",
    });
  });

  it("includes provider_asserted in ContactVerificationMethod", () => {
    const method: ContactVerificationMethod = "provider_asserted";
    expect(CUSTD_CONTACT_VERIFICATION_METHODS).toContain(method);
  });

  it("resolves verification status with explicit status taking precedence", () => {
    expect(resolveContactVerificationStatus({ status: "pending", verified: true })).toBe("pending");
    expect(resolveContactVerificationStatus({ verified: true, pending: true })).toBe("verified");
    expect(resolveContactVerificationStatus({ verified: false, pending: true })).toBe("pending");
    expect(resolveContactVerificationStatus({ verified: false, pending: false })).toBe("unverified");
    expect(resolveContactVerificationStatus({})).toBe("unverified");
  });
});
