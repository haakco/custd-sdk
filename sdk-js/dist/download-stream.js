// Streaming downloads: the body is handed to the caller as it arrives, with the response
// metadata the server sent, so a large export never has to fit in memory.
/**
 * Wraps a successful response as a stream. With `byteSize`, the body errors as soon as it runs past
 * that length or ends short of it, so a truncated download never reads as complete.
 */
export function responseDownloadStream(response, operation, byteSize) {
    const body = response.body ?? new ReadableStream({ start: (controller) => controller.close() });
    return {
        body: byteSize === undefined ? body : lengthCheckedBody(body, byteSize, operation),
        contentType: response.headers.get("content-type") ?? "",
        requestId: response.headers.get("x-request-id") ?? "",
    };
}
function lengthCheckedBody(body, byteSize, operation) {
    let received = 0;
    const mismatch = () => new Error(`custd: ${operation} content length mismatch`);
    return body.pipeThrough(new TransformStream({
        transform(chunk, controller) {
            received += chunk.byteLength;
            if (received > byteSize)
                controller.error(mismatch());
            else
                controller.enqueue(chunk);
        },
        flush(controller) {
            if (received !== byteSize)
                controller.error(mismatch());
        },
    }));
}
/** Reads a whole stream into memory, refusing one longer than `maxBytes`. */
export async function readDownloadStream(body, maxBytes, operation) {
    const reader = body.getReader();
    const chunks = [];
    let total = 0;
    while (true) {
        const { done, value } = await reader.read();
        if (done)
            break;
        total += value.byteLength;
        if (total > maxBytes) {
            await reader.cancel();
            throw new Error(`custd: ${operation} exceeds ${maxBytes / (1024 * 1024)} MiB`);
        }
        chunks.push(value);
    }
    const result = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
        result.set(chunk, offset);
        offset += chunk.byteLength;
    }
    return result;
}
/** The largest download readVerifiedDownload holds in memory; a stream has no limit. */
const maxVerifiedDownloadBytes = 64 * 1024 * 1024;
/**
 * Wraps a successful file download, refusing one without valid Content-Length and X-Checksum-SHA256
 * headers before any of the body is read.
 */
export async function verifiedResponseDownloadStream(response, operation) {
    const lengthHeader = response.headers.get("content-length")?.trim() ?? "";
    const byteSize = Number(lengthHeader);
    const checksumSha256 = (response.headers.get("x-checksum-sha256") ?? "").trim().toLowerCase();
    if (!/^\d+$/.test(lengthHeader) || !Number.isSafeInteger(byteSize)) {
        await response.body?.cancel();
        throw new Error(`custd: ${operation} content length is invalid`);
    }
    if (!/^[a-f0-9]{64}$/.test(checksumSha256)) {
        await response.body?.cancel();
        throw new Error(`custd: ${operation} checksum header is invalid`);
    }
    return { ...responseDownloadStream(response, operation, byteSize), byteSize, checksumSha256 };
}
/** Reads a verified download into memory, up to 64 MiB, and checks its SHA-256 against the server's. */
export async function readVerifiedDownload(stream, operation) {
    if (stream.byteSize > maxVerifiedDownloadBytes) {
        await stream.body.cancel();
        throw new Error(`custd: ${operation} exceeds 64 MiB`);
    }
    const bytes = await readDownloadStream(stream.body, maxVerifiedDownloadBytes, operation);
    if ((await sha256Hex(bytes)) !== stream.checksumSha256) {
        throw new Error(`custd: ${operation} checksum mismatch`);
    }
    return { bytes, checksumSha256: stream.checksumSha256, byteSize: stream.byteSize };
}
async function sha256Hex(bytes) {
    const digest = new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", Uint8Array.from(bytes).buffer));
    return Array.from(digest, (value) => value.toString(16).padStart(2, "0")).join("");
}
