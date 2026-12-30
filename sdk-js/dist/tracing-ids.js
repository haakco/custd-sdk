const traceparentPattern = /^(?!ff)([0-9a-f]{2})-(?!0{32})([0-9a-f]{32})-(?!0{16})([0-9a-f]{16})-[0-9a-f]{2}(-.*)?$/u;
/** The caller's place in a trace, or undefined when the header is absent or malformed. */
export function callerOf(traceparent) {
    const part = traceparentPattern.exec(traceparent ?? "");
    if (!part || (part[1] === "00" && part[4] !== undefined))
        return undefined;
    return { traceId: part[2], spanId: part[3] };
}
/** As many random bytes as asked, in lower-case hexadecimal. */
export function randomId(bytes) {
    return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
