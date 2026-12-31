import { describe, expect, it } from "vitest";
import {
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

  it("normalizes international, IDD, national, fullwidth, and dirty phone inputs into E.164", () => {
    expect(normalizePhoneInput("+27 82 123 4567")).toEqual({
      cleaned: "+27 82 123 4567",
      e164: "+27821234567",
      region: null,
      isValidE164: true,
    });

    expect(normalizePhoneInput("+27 (0) 82 123 4567")).toEqual({
      cleaned: "+27 (0) 82 123 4567",
      e164: "+27821234567",
      region: null,
      isValidE164: true,
    });

    expect(normalizePhoneInput("082 123 4567", "ZA")).toEqual({
      cleaned: "082 123 4567",
      e164: "+27821234567",
      region: "ZA",
      isValidE164: true,
    });

    expect(normalizePhoneInput("(415) 555-0100", "US")).toEqual({
      cleaned: "(415) 555-0100",
      e164: "+14155550100",
      region: "US",
      isValidE164: true,
    });

    expect(normalizePhoneInput("1-415-555-0100", "US")).toEqual({
      cleaned: "1-415-555-0100",
      e164: "+14155550100",
      region: "US",
      isValidE164: true,
    });

    // Italian fixed-line numbers retain their leading trunk zero in E.164.
    expect(normalizePhoneInput("06 1234 5678", "IT")).toEqual({
      cleaned: "06 1234 5678",
      e164: "+390612345678",
      region: "IT",
      isValidE164: true,
    });

    expect(normalizePhoneInput("0044 7700 900123", "ZA")).toEqual({
      cleaned: "0044 7700 900123",
      e164: "+447700900123",
      region: "ZA",
      isValidE164: true,
    });

    expect(normalizePhoneInput("\u200B ＋２７ ８２ １２３ ４５６７ \u200F", "za")).toEqual({
      cleaned: "+27 82 123 4567",
      e164: "+27821234567",
      region: "ZA",
      isValidE164: true,
    });
  });

  it("keeps cleaned text and returns null E.164 for incomplete, unmapped, or non-numeric inputs", () => {
    expect(normalizePhoneInput("082 123 4567")).toEqual({
      cleaned: "082 123 4567",
      e164: null,
      region: null,
      isValidE164: false,
    });

    expect(normalizePhoneInput("123", "ZA")).toEqual({
      cleaned: "123",
      e164: null,
      region: "ZA",
      isValidE164: false,
    });

    expect(normalizePhoneInput("call +27821234567", "ZA")).toEqual({
      cleaned: "call +27821234567",
      e164: null,
      region: "ZA",
      isValidE164: false,
    });

    expect(normalizePhoneInput("082 123 4567", "IS")).toEqual({
      cleaned: "082 123 4567",
      e164: null,
      region: "IS",
      isValidE164: false,
    });
  });

  it("resolves verification status with explicit status taking precedence", () => {
    expect(resolveContactVerificationStatus({ status: "pending", verified: true })).toBe("pending");
    expect(resolveContactVerificationStatus({ verified: true, pending: true })).toBe("verified");
    expect(resolveContactVerificationStatus({ verified: false, pending: true })).toBe("pending");
    expect(resolveContactVerificationStatus({ verified: false, pending: false })).toBe("unverified");
    expect(resolveContactVerificationStatus({})).toBe("unverified");
  });
});
