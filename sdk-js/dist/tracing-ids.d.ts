/** A place in a trace, as W3C traceparent names it: 32 and 16 lower-case hexadecimal characters. */
export interface TraceIds {
    traceId: string;
    spanId: string;
}
/** The caller's place in a trace, or undefined when the header is absent or malformed. */
export declare function callerOf(traceparent: string | null | undefined): TraceIds | undefined;
/** As many random bytes as asked, in lower-case hexadecimal. */
export declare function randomId(bytes: number): string;
