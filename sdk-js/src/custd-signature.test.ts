import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { verifyCustdSignature } from "./custd-signature.js";

type SignatureCase = {
  name: string;
  secret: string;
  header: string;
  bodyBase64: string;
  nowUnix: number;
  toleranceSeconds?: number;
  valid: boolean;
};

const fixture: { cases: SignatureCase[] } = JSON.parse(
  readFileSync(new URL("../../contract-fixtures/custd-signature.json", import.meta.url), "utf8"),
);

describe("verifyCustdSignature", () => {
  it.each(fixture.cases)("$name", ({ secret, header, bodyBase64, nowUnix, toleranceSeconds, valid }) => {
    const body = Uint8Array.from(atob(bodyBase64), (char) => char.charCodeAt(0));
    expect(verifyCustdSignature({ secret, header, body, nowUnix, toleranceSeconds })).toBe(valid);
  });

  it("refuses a missing header", () => {
    expect(verifyCustdSignature({ secret: "s", header: undefined, body: new Uint8Array() })).toBe(false);
  });
});
