import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CUSTD_JOB_SIGNATURE_PREVIOUS_HEADER, verifyCustdSignature } from "./custd-signature.js";
import { CUSTD_JOB_SIGNATURE_PREVIOUS_HEADER as INDEX_PREVIOUS_HEADER } from "./index.js";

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

function signBody(secret: string, signedAt: number, body: Uint8Array): string {
  const digest = createHmac("sha256", secret).update(`${signedAt}.`).update(body).digest("hex");
  return `t=${signedAt},v1=${digest}`;
}

describe("verifyCustdSignature", () => {
  it.each(fixture.cases)("$name", ({ secret, header, bodyBase64, nowUnix, toleranceSeconds, valid }) => {
    const body = Uint8Array.from(atob(bodyBase64), (char) => char.charCodeAt(0));
    expect(verifyCustdSignature({ secret, header, body, nowUnix, toleranceSeconds })).toBe(valid);
  });

  it("refuses a missing header", () => {
    expect(verifyCustdSignature({ secret: "s", header: undefined, body: new Uint8Array() })).toBe(false);
  });

  it("exports the previous job signature header constant", () => {
    expect(CUSTD_JOB_SIGNATURE_PREVIOUS_HEADER).toBe("X-Custd-Job-Signature-Previous");
    expect(INDEX_PREVIOUS_HEADER).toBe("X-Custd-Job-Signature-Previous");
  });

  it("supports dual-header and dual-secret verification during rotation", () => {
    const body = new TextEncoder().encode('{"jobId":"job-1"}');
    const nowUnix = 1797600000;
    const oldSecret = "jobsec_old";
    const newSecret = "jobsec_new";
    const newHeader = signBody(newSecret, nowUnix, body);
    const oldHeader = signBody(oldSecret, nowUnix, body);
    const expiredOldHeader = signBody(oldSecret, nowUnix - 301, body);

    // Caller holding old secret passes both X-Custd-Job-Signature and X-Custd-Job-Signature-Previous.
    expect(
      verifyCustdSignature({
        secret: oldSecret,
        header: newHeader,
        previousHeader: oldHeader,
        body,
        nowUnix,
      }),
    ).toBe(true);

    // Caller holding both secrets receives a call signed with old secret in primary header.
    expect(
      verifyCustdSignature({
        secret: newSecret,
        previousSecret: oldSecret,
        header: oldHeader,
        body,
        nowUnix,
      }),
    ).toBe(true);

    // Expired previousHeader is still rejected.
    expect(
      verifyCustdSignature({
        secret: oldSecret,
        header: newHeader,
        previousHeader: expiredOldHeader,
        body,
        nowUnix,
      }),
    ).toBe(false);

    // Tampered body fails even with previousHeader.
    expect(
      verifyCustdSignature({
        secret: oldSecret,
        header: newHeader,
        previousHeader: oldHeader,
        body: new TextEncoder().encode('{"jobId":"job-2"}'),
        nowUnix,
      }),
    ).toBe(false);
  });

  it("blocks NaN, Infinity, and negative replay-window bypasses", () => {
    const body = new TextEncoder().encode('{"jobId":"job-1"}');
    const nowUnix = 1797600000;
    const secret = "jobsec_secret";
    const freshHeader = signBody(secret, nowUnix, body);
    const ancientHeader = signBody(secret, nowUnix - 86400 * 365, body);

    expect(verifyCustdSignature({ secret, header: ancientHeader, body, nowUnix, toleranceSeconds: Number.NaN })).toBe(
      false,
    );
    expect(
      verifyCustdSignature({
        secret,
        header: ancientHeader,
        body,
        nowUnix,
        toleranceSeconds: Number.POSITIVE_INFINITY,
      }),
    ).toBe(false);
    expect(
      verifyCustdSignature({ secret, header: freshHeader, body, nowUnix, toleranceSeconds: Number.NEGATIVE_INFINITY }),
    ).toBe(false);
    expect(verifyCustdSignature({ secret, header: freshHeader, body, nowUnix, toleranceSeconds: -1 })).toBe(false);
    expect(verifyCustdSignature({ secret, header: ancientHeader, body, nowUnix: Number.NaN })).toBe(false);
    expect(verifyCustdSignature({ secret, header: ancientHeader, body, nowUnix: Number.POSITIVE_INFINITY })).toBe(
      false,
    );
    expect(verifyCustdSignature({ secret, header: ancientHeader, body, nowUnix: Number.NEGATIVE_INFINITY })).toBe(
      false,
    );
  });

  it("never throws on null, undefined, string[], or malformed inputs", () => {
    const body = new TextEncoder().encode('{"jobId":"job-1"}');
    const nowUnix = 1797600000;
    const secret = "jobsec_secret";
    const validHeader = signBody(secret, nowUnix, body);

    expect(verifyCustdSignature(null as never)).toBe(false);
    expect(verifyCustdSignature(undefined as never)).toBe(false);
    expect(verifyCustdSignature("not-an-object" as never)).toBe(false);
    expect(verifyCustdSignature({ secret, header: [validHeader] as never, body, nowUnix })).toBe(false);
    expect(verifyCustdSignature({ secret, header: null, previousHeader: [validHeader], body, nowUnix })).toBe(false);
    expect(verifyCustdSignature({ secret, header: 123 as never, body, nowUnix })).toBe(false);
    expect(verifyCustdSignature({ secret: null as never, header: validHeader, body, nowUnix })).toBe(false);
    expect(verifyCustdSignature({ secret: 123 as never, header: validHeader, body, nowUnix })).toBe(false);
    expect(
      verifyCustdSignature({
        secret,
        previousSecret: 123 as never,
        header: validHeader,
        body,
        nowUnix,
      }),
    ).toBe(false);
    expect(verifyCustdSignature({ secret, header: validHeader, body: null as never, nowUnix })).toBe(false);
    expect(verifyCustdSignature({ secret, header: validHeader, body: '{"jobId":"job-1"}' as never, nowUnix })).toBe(
      false,
    );
  });
});
