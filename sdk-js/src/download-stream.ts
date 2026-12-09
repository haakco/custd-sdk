// Streaming downloads: the body is handed to the caller as it arrives, with the response
// metadata the server sent, so a large export never has to fit in memory.

/** A download read as it arrives, with the response metadata the server sent. */
export type CustdDownloadStream = {
  /** The body. Reading it to the end checks any length the SDK knows; cancel it to stop early. */
  body: ReadableStream<Uint8Array>;
  /** The Content-Type header; empty when the server sent none. */
  contentType: string;
  /** The server's X-Request-Id, to quote when reporting a problem; empty when the server sent none. */
  requestId: string;
};

/**
 * Wraps a successful response as a stream. With `byteSize`, the body errors as soon as it runs past
 * that length or ends short of it, so a truncated download never reads as complete.
 */
export function responseDownloadStream(response: Response, operation: string, byteSize?: number): CustdDownloadStream {
  const body = response.body ?? new ReadableStream<Uint8Array>({ start: (controller) => controller.close() });
  return {
    body: byteSize === undefined ? body : lengthCheckedBody(body, byteSize, operation),
    contentType: response.headers.get("content-type") ?? "",
    requestId: response.headers.get("x-request-id") ?? "",
  };
}

function lengthCheckedBody(
  body: ReadableStream<Uint8Array>,
  byteSize: number,
  operation: string,
): ReadableStream<Uint8Array> {
  let received = 0;
  const mismatch = () => new Error(`custd: ${operation} content length mismatch`);
  return body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        received += chunk.byteLength;
        if (received > byteSize) controller.error(mismatch());
        else controller.enqueue(chunk);
      },
      flush(controller) {
        if (received !== byteSize) controller.error(mismatch());
      },
    }),
  );
}

/** Reads a whole stream into memory, refusing one longer than `maxBytes`. */
export async function readDownloadStream(
  body: ReadableStream<Uint8Array>,
  maxBytes: number,
  operation: string,
): Promise<Uint8Array> {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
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

/**
 * A file download whose length and SHA-256 the server declared in Content-Length and X-Checksum-SHA256.
 * The body errors if it runs past or ends short of `byteSize`; `checksumSha256` is the server's digest,
 * which the caller checks against the bytes it stored.
 */
export type VerifiedDownloadStream = CustdDownloadStream & {
  byteSize: number;
  checksumSha256: string;
};

/** A whole file download held in memory, after its length and SHA-256 matched the server's headers. */
export type VerifiedDownload = {
  bytes: Uint8Array;
  checksumSha256: string;
  byteSize: number;
};

/** The largest download readVerifiedDownload holds in memory; a stream has no limit. */
const maxVerifiedDownloadBytes = 64 * 1024 * 1024;

/**
 * Wraps a successful file download, refusing one without valid Content-Length and X-Checksum-SHA256
 * headers before any of the body is read.
 */
export async function verifiedResponseDownloadStream(
  response: Response,
  operation: string,
): Promise<VerifiedDownloadStream> {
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
export async function readVerifiedDownload(
  stream: VerifiedDownloadStream,
  operation: string,
): Promise<VerifiedDownload> {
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

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", Uint8Array.from(bytes).buffer));
  return Array.from(digest, (value) => value.toString(16).padStart(2, "0")).join("");
}
