/** Header carrying the signature on a customer webhook delivery. */
export declare const CUSTD_WEBHOOK_SIGNATURE_HEADER = "X-Custd-Webhook-Signature";
/** Header carrying the signature on a durable job call to your app. */
export declare const CUSTD_JOB_SIGNATURE_HEADER = "X-Custd-Job-Signature";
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
export declare function verifyCustdSignature(input: CustdSignatureInput): boolean;
