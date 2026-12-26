import { createHmac, timingSafeEqual } from "node:crypto";

/** Header carrying the signature on a customer webhook delivery. */
export const CUSTD_WEBHOOK_SIGNATURE_HEADER = "X-Custd-Webhook-Signature";
/** Header carrying the signature on a durable job call to your app. */
export const CUSTD_JOB_SIGNATURE_HEADER = "X-Custd-Job-Signature";

const DEFAULT_TOLERANCE_SECONDS = 300;
const SIGNATURE_PATTERN = /^t=(\d{1,15}),v1=([0-9a-f]{64})$/;

export type CustdSignatureInput = {
  /** The webhook's signing secret, or the environment's job signing secret. */
  secret: string;
  /** The signature header exactly as received. */
  header: string | null | undefined;
  /** The raw request bytes, before any JSON parsing. */
  body: Uint8Array;
  /** How far the signed time may be from now, either way. Default 300 seconds. */
  toleranceSeconds?: number;
  /** Current Unix time in seconds. For tests. */
  nowUnix?: number;
};

/** Whether Custd signed this body recently. False for anything malformed; never throws. */
export function verifyCustdSignature(input: CustdSignatureInput): boolean {
  const match = SIGNATURE_PATTERN.exec(input.header ?? "");
  if (!match || !input.secret) return false;
  const [, signedAt, signature] = match;
  const now = input.nowUnix ?? Math.floor(Date.now() / 1000);
  if (Math.abs(now - Number(signedAt)) > (input.toleranceSeconds ?? DEFAULT_TOLERANCE_SECONDS)) return false;
  const expected = createHmac("sha256", input.secret).update(`${signedAt}.`).update(input.body).digest("hex");
  const encoder = new TextEncoder();
  return timingSafeEqual(encoder.encode(expected), encoder.encode(signature));
}
