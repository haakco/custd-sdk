import { describe, expect, it } from "vitest";
import { parseApplicationIdentityClaims, readApplicationIdentityClaims } from "./application-identity-claims.js";

const claims = {
  sub: "principal-1",
  name: "Zoë Ndlovu",
  locale: "en-ZA",
  zoneinfo: "Africa/Johannesburg",
  updated_at: 1_764_500_000,
  email: "zoe@example.com",
  email_verified: true,
  phone_number: "+27215550100",
  phone_number_verified: false,
  address: { street_address: "1 Main Rd", locality: "Cape Town", postal_code: "8001", country: "ZA" },
};

function idToken(payload: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  const base64 = btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `e30.${base64}.signature`;
}

describe("application identity claims", () => {
  it("reads the standard claims from an ID token, keeping UTF-8 names and dropping extension claims", () => {
    expect(
      readApplicationIdentityClaims(idToken({ ...claims, iss: "https://auth.example.com", groups: ["g"] })),
    ).toEqual(claims);
  });

  it("refuses a claim of the wrong type and a missing subject", () => {
    expect(() => parseApplicationIdentityClaims({ ...claims, email_verified: "true" })).toThrow(TypeError);
    expect(() => parseApplicationIdentityClaims({ email: "zoe@example.com" })).toThrow(TypeError);
  });
});
