import { createHmac, timingSafeEqual } from "node:crypto";

/** Header carrying the signature on a customer webhook delivery. */
export const CUSTD_WEBHOOK_SIGNATURE_HEADER = "X-Custd-Webhook-Signature";
/** Header carrying the signature on a durable job call to your app. */
export const CUSTD_JOB_SIGNATURE_HEADER = "X-Custd-Job-Signature";
/** Header carrying the signature signed with the previous durable job secret during rotation. */
export const CUSTD_JOB_SIGNATURE_PREVIOUS_HEADER = "X-Custd-Job-Signature-Previous";

const DEFAULT_TOLERANCE_SECONDS = 300;
const SIGNATURE_PATTERN = /^t=(\d{1,15}),v1=([0-9a-f]{64})$/;

export type CustdSignatureInput = {
  /** The webhook's signing secret, or the environment's job signing secret. */
  secret: string;
  /** Optional previous signing secret accepted during a rotation grace window. */
  previousSecret?: string;
  /** The signature header exactly as received. */
  header: unknown;
  /** Optional previous signature header (X-Custd-Job-Signature-Previous) sent during rotation. */
  previousHeader?: unknown;
  /** The raw request bytes, before any JSON parsing. */
  body: Uint8Array;
  /** How far the signed time may be from now, either way. Default 300 seconds. */
  toleranceSeconds?: number;
  /** Current Unix time in seconds. For tests. */
  nowUnix?: number;
};

function verifySingleHeader(
  header: unknown,
  secrets: readonly string[],
  body: Uint8Array,
  now: number,
  tolerance: number,
): boolean {
  if (typeof header !== "string") return false;
  const match = SIGNATURE_PATTERN.exec(header);
  if (!match) return false;
  const [, signedAt, signature] = match;
  if (Math.abs(now - Number(signedAt)) > tolerance) return false;
  const encoder = new TextEncoder();
  const received = encoder.encode(signature);
  const prefix = `${signedAt}.`;
  for (const secret of secrets) {
    const expected = encoder.encode(createHmac("sha256", secret).update(prefix).update(body).digest("hex"));
    if (expected.length === received.length && timingSafeEqual(expected, received)) {
      return true;
    }
  }
  return false;
}

/** Whether Custd signed this body recently. False for anything malformed; never throws. */
export function verifyCustdSignature(input: CustdSignatureInput): boolean {
  if (input == null || typeof input !== "object") return false;
  if (typeof input.secret !== "string") return false;
  if (input.previousSecret !== undefined && typeof input.previousSecret !== "string") return false;
  if (!(input.body instanceof Uint8Array)) return false;

  const tolerance = input.toleranceSeconds === undefined ? DEFAULT_TOLERANCE_SECONDS : input.toleranceSeconds;
  const now = input.nowUnix === undefined ? Math.floor(Date.now() / 1000) : input.nowUnix;
  if (typeof tolerance !== "number" || !Number.isFinite(tolerance) || tolerance < 0) return false;
  if (typeof now !== "number" || !Number.isFinite(now)) return false;

  const secrets: string[] = [];
  if (input.secret.length > 0) secrets.push(input.secret);
  if (typeof input.previousSecret === "string" && input.previousSecret.length > 0) {
    secrets.push(input.previousSecret);
  }
  if (secrets.length === 0) return false;

  return (
    verifySingleHeader(input.header, secrets, input.body, now, tolerance) ||
    verifySingleHeader(input.previousHeader, secrets, input.body, now, tolerance)
  );
}
