import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { custdForwardedVisitorAddress, verifyCustdVisitorAddress } from "./index.js";

type Fixture = {
  cases: Array<{
    name: string;
    publicKey: string;
    environmentId: string;
    header: string;
    nowUnix: number;
    address: string | null;
  }>;
  forwarded: Array<{ name: string; forwardedFor: string; trustedProxyCidrs: string; address: string | null }>;
};

const fixture = JSON.parse(
  readFileSync(new URL("../../contract-fixtures/custd-visitor-address.json", import.meta.url), "utf8"),
) as Fixture;

describe("verifyCustdVisitorAddress", () => {
  it.each(fixture.cases)("$name", ({ publicKey, environmentId, header, nowUnix, address }) => {
    expect(verifyCustdVisitorAddress({ publicKey, environmentId, header, nowUnix })).toBe(address);
  });

  it("answers nothing for a missing header or setting", () => {
    expect(verifyCustdVisitorAddress({ publicKey: undefined, environmentId: undefined, header: undefined })).toBeNull();
  });
});

describe("custdForwardedVisitorAddress", () => {
  it.each(fixture.forwarded)("$name", ({ forwardedFor, trustedProxyCidrs, address }) => {
    expect(custdForwardedVisitorAddress(forwardedFor, trustedProxyCidrs)).toBe(address);
  });
});
