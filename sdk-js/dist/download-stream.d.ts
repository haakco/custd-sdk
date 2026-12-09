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
export declare function responseDownloadStream(response: Response, operation: string, byteSize?: number): CustdDownloadStream;
/** Reads a whole stream into memory, refusing one longer than `maxBytes`. */
export declare function readDownloadStream(body: ReadableStream<Uint8Array>, maxBytes: number, operation: string): Promise<Uint8Array>;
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
/**
 * Wraps a successful file download, refusing one without valid Content-Length and X-Checksum-SHA256
 * headers before any of the body is read.
 */
export declare function verifiedResponseDownloadStream(response: Response, operation: string): Promise<VerifiedDownloadStream>;
/** Reads a verified download into memory, up to 64 MiB, and checks its SHA-256 against the server's. */
export declare function readVerifiedDownload(stream: VerifiedDownloadStream, operation: string): Promise<VerifiedDownload>;
