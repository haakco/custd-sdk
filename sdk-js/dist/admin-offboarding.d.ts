import { OffboardingCalls } from "./admin-offboarding-calls.js";
import { type VerifiedDownload, type VerifiedDownloadStream } from "./download-stream.js";
import { type ApiRequester, type RequestOptions } from "./request.js";
export type OffboardingDownloadResponse = VerifiedDownload;
/**
 * The offboarding bundle as it arrives. The body errors if it runs past or ends short of
 * `byteSize`; `checksumSha256` is the server's digest, which the caller checks against the
 * bytes it stored before acknowledging the export.
 */
export type OffboardingDownloadStream = VerifiedDownloadStream;
type AdminDownloader = (path: string, options?: RequestOptions) => Promise<OffboardingDownloadStream>;
/**
 * OffboardingClient owns the offboarding schedule and one-off request
 * surfaces. Its types mirror the current admin-api JSON wire contract.
 */
export declare class OffboardingClient extends OffboardingCalls {
    private readonly downloadBinary;
    constructor(request: ApiRequester, downloadBinary: AdminDownloader);
    downloadStream(requestUuid: string, options?: RequestOptions): Promise<OffboardingDownloadStream>;
    download(requestUuid: string, options?: RequestOptions): Promise<OffboardingDownloadResponse>;
}
export {};
