/** Header carrying the signature on a customer webhook delivery. */
export declare const CUSTD_WEBHOOK_SIGNATURE_HEADER = "X-Custd-Webhook-Signature";
/** Header carrying the signature on a durable job call to your app. */
export declare const CUSTD_JOB_SIGNATURE_HEADER = "X-Custd-Job-Signature";
/** Header carrying the signature signed with the previous durable job secret during rotation. */
export declare const CUSTD_JOB_SIGNATURE_PREVIOUS_HEADER = "X-Custd-Job-Signature-Previous";
/** Header carrying the signature on a workflow call to your app. */
export declare const CUSTD_WORKFLOW_SIGNATURE_HEADER = "X-Custd-Workflow-Signature";
/** Header carrying the signature signed with the previous workflow secret, for 24 hours after a rotation. */
export declare const CUSTD_WORKFLOW_SIGNATURE_PREVIOUS_HEADER = "X-Custd-Workflow-Signature-Previous";
/** Header carrying the signature on an alert or app notification webhook. */
export declare const CUSTD_NOTIFICATION_SIGNATURE_HEADER = "X-Custd-Signature";
/** Header carrying the Unix time that the notification signature signs. */
export declare const CUSTD_NOTIFICATION_TIMESTAMP_HEADER = "X-Custd-Timestamp";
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
/** Whether Custd signed this body recently. False for anything malformed; never throws. */
export declare function verifyCustdSignature(input: CustdSignatureInput): boolean;
/**
 * Whether Custd signed this alert or app notification webhook recently. False for anything
 * malformed; never throws.
 */
export declare function verifyCustdNotificationSignature(input: CustdNotificationSignatureInput): boolean;
