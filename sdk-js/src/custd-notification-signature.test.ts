import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CUSTD_NOTIFICATION_SIGNATURE_HEADER,
  CUSTD_NOTIFICATION_TIMESTAMP_HEADER,
  verifyCustdNotificationSignature,
} from "./index.js";

type NotificationSignatureCase = {
  name: string;
  secret: string;
  header: string;
  timestamp: string;
  bodyBase64: string;
  nowUnix: number;
  toleranceSeconds?: number;
  valid: boolean;
};

const fixture: { cases: NotificationSignatureCase[] } = JSON.parse(
  readFileSync(new URL("../../contract-fixtures/custd-notification-signature.json", import.meta.url), "utf8"),
);

describe("verifyCustdNotificationSignature", () => {
  it.each(fixture.cases)("$name", ({ bodyBase64, valid, name: _name, ...input }) => {
    const body = Uint8Array.from(atob(bodyBase64), (char) => char.charCodeAt(0));
    expect(verifyCustdNotificationSignature({ ...input, body })).toBe(valid);
  });

  it("refuses missing headers", () => {
    const { bodyBase64: _body, ...input } = fixture.cases[0];
    const body = new Uint8Array();
    expect(verifyCustdNotificationSignature({ ...input, body, header: undefined })).toBe(false);
    expect(verifyCustdNotificationSignature({ ...input, body, timestamp: undefined })).toBe(false);
  });

  it("names the headers Custd sends", () => {
    expect(CUSTD_NOTIFICATION_SIGNATURE_HEADER).toBe("X-Custd-Signature");
    expect(CUSTD_NOTIFICATION_TIMESTAMP_HEADER).toBe("X-Custd-Timestamp");
  });
});
