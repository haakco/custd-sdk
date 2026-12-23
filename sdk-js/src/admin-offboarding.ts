import { OffboardingCalls } from "./admin-offboarding-calls.js";
import { readVerifiedDownload, type VerifiedDownload, type VerifiedDownloadStream } from "./download-stream.js";
import { type ApiRequester, apiPath, type RequestOptions } from "./request.js";

// OffboardingRequesterKind says whether a person or a machine credential
// requested the offboarding.
export type OffboardingRequesterKind = "human" | "machine";

// OffboardingDownloadResponse contains authenticated bytes and verified
// response integrity metadata.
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
export class OffboardingClient extends OffboardingCalls {
  constructor(
    request: ApiRequester,
    private readonly downloadBinary: AdminDownloader,
  ) {
    super(request);
  }

  // downloadStream returns the bundle as it arrives, for a bundle too large to hold in memory.
  // Pass options.signal to stop the transfer.
  downloadStream(requestUuid: string, options?: RequestOptions): Promise<OffboardingDownloadStream> {
    return this.downloadBinary(apiPath("/admin/offboarding/requests/{requestUuid}/download", { requestUuid }), options);
  }

  // download returns authenticated bytes with verified checksum and length, up to 64 MiB.
  async download(requestUuid: string, options?: RequestOptions): Promise<OffboardingDownloadResponse> {
    return readVerifiedDownload(await this.downloadStream(requestUuid, options), "offboarding download");
  }
}
