import { createHmac, timingSafeEqual } from "node:crypto";

/** Header carrying the signature on a customer webhook delivery. */
export const CUSTD_WEBHOOK_SIGNATURE_HEADER = "X-Custd-Webhook-Signature";
/** Header carrying the signature on a durable job call to your app. */
export const CUSTD_JOB_SIGNATURE_HEADER = "X-Custd-Job-Signature";
/** Header carrying the signature signed with the previous durable job secret during rotation. */
export const CUSTD_JOB_SIGNATURE_PREVIOUS_HEADER = "X-Custd-Job-Signature-Previous";
/** Header carrying the signature on a workflow call to your app. */
export const CUSTD_WORKFLOW_SIGNATURE_HEADER = "X-Custd-Workflow-Signature";
/** Header carrying the signature signed with the previous workflow secret, for 24 hours after a rotation. */
export const CUSTD_WORKFLOW_SIGNATURE_PREVIOUS_HEADER = "X-Custd-Workflow-Signature-Previous";
/** Header carrying the signature on an alert or app notification webhook. */
export const CUSTD_NOTIFICATION_SIGNATURE_HEADER = "X-Custd-Signature";
/** Header carrying the Unix time that the notification signature signs. */
export const CUSTD_NOTIFICATION_TIMESTAMP_HEADER = "X-Custd-Timestamp";

const DEFAULT_TOLERANCE_SECONDS = 300;
const SIGNATURE_PATTERN = /^t=(\d{1,15}),v1=([0-9a-f]{64})$/;
const NOTIFICATION_SIGNATURE_PATTERN = /^v1=([0-9a-f]{64})$/;
const NOTIFICATION_TIMESTAMP_PATTERN = /^\d{1,15}$/;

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

/** One alert or app notification webhook call from Custd. */
export type CustdNotificationSignatureInput = {
  /** The webhook's signing secret. */
  secret: string;
  /** The X-Custd-Signature header exactly as received. */
  header: unknown;
  /** The X-Custd-Timestamp header exactly as received. */
  timestamp: unknown;
  /** The raw request bytes, before any JSON parsing. */
  body: Uint8Array;
  /** How far the signed time may be from now, either way. Default 300 seconds. */
  toleranceSeconds?: number;
  /** Current Unix time in seconds. For tests. */
  nowUnix?: number;
};

type SignedCall = { body: Uint8Array; toleranceSeconds?: number; nowUnix?: number };

/** What every Custd signature is checked against, whichever headers carry it. */
function isSigned(call: SignedCall, secrets: readonly string[], signedAt: string, signature: string): boolean {
  const { body, toleranceSeconds = DEFAULT_TOLERANCE_SECONDS, nowUnix = Math.floor(Date.now() / 1000) } = call;
  if (!(body instanceof Uint8Array)) return false;
  if (!Number.isFinite(toleranceSeconds) || toleranceSeconds < 0 || !Number.isFinite(nowUnix)) return false;
  if (Math.abs(nowUnix - Number(signedAt)) > toleranceSeconds) return false;
  const encoder = new TextEncoder();
  const received = encoder.encode(signature);
  return secrets.some((secret) => {
    if (secret === "") return false;
    const expected = encoder.encode(createHmac("sha256", secret).update(`${signedAt}.`).update(body).digest("hex"));
    return expected.length === received.length && timingSafeEqual(expected, received);
  });
}

/** Whether Custd signed this body recently. False for anything malformed; never throws. */
export function verifyCustdSignature(input: CustdSignatureInput): boolean {
  if (input == null || typeof input !== "object") return false;
  const { secret, previousSecret = "", header, previousHeader } = input;
  if (typeof secret !== "string" || typeof previousSecret !== "string") return false;
  return [header, previousHeader].some((candidate) => {
    const match = typeof candidate === "string" ? SIGNATURE_PATTERN.exec(candidate) : null;
    return match !== null && isSigned(input, [secret, previousSecret], match[1], match[2]);
  });
}

/**
 * Whether Custd signed this alert or app notification webhook recently. False for anything
 * malformed; never throws.
 */
export function verifyCustdNotificationSignature(input: CustdNotificationSignatureInput): boolean {
  if (input == null || typeof input !== "object") return false;
  const { secret, header, timestamp } = input;
  if (typeof secret !== "string" || typeof header !== "string" || typeof timestamp !== "string") return false;
  const match = NOTIFICATION_SIGNATURE_PATTERN.exec(header);
  return (
    match !== null && NOTIFICATION_TIMESTAMP_PATTERN.test(timestamp) && isSigned(input, [secret], timestamp, match[1])
  );
}
