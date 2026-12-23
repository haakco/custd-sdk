import { type SubjectExportArtifactScope, SubjectExportCalls } from "./admin-subject-export-calls.js";
import { readVerifiedDownload, type VerifiedDownload, type VerifiedDownloadStream } from "./download-stream.js";
import { type ApiRequester, apiPath, type RequestOptions } from "./request.js";

/** A subject export bundle held in memory, after its length and SHA-256 matched the server's headers. */
export type SubjectExportDownload = VerifiedDownload;

/**
 * A subject export bundle as it arrives. The body errors if it runs past or ends short of `byteSize`;
 * `checksumSha256` is the server's digest, which the caller checks against the bytes it stored.
 */
export type SubjectExportDownloadStream = VerifiedDownloadStream;

type AdminDownloader = (path: string, options?: RequestOptions) => Promise<SubjectExportDownloadStream>;

/**
 * SubjectExportClient owns per-tenant subject export requests. A downloaded
 * bundle is the subject's personal data; it must not be logged or echoed into errors.
 */
export class SubjectExportClient extends SubjectExportCalls {
  constructor(
    request: ApiRequester,
    private readonly downloadBinary: AdminDownloader,
  ) {
    super(request);
  }

  /**
   * Returns one artifact of a completed export as it arrives, for a bundle too large to hold in memory;
   * scope names the artifact. An expired export answers 410: request a new export. Pass options.signal
   * to stop the transfer.
   */
  downloadStream(
    requestId: string,
    scope: SubjectExportArtifactScope,
    options?: RequestOptions,
  ): Promise<SubjectExportDownloadStream> {
    return this.downloadBinary(
      apiPath("/admin/subject-exports/{requestId}/download", { requestId }, { scope }),
      options,
    );
  }

  /** Returns one artifact of a completed export with verified checksum and length, up to 64 MiB. */
  async download(
    requestId: string,
    scope: SubjectExportArtifactScope,
    options?: RequestOptions,
  ): Promise<SubjectExportDownload> {
    return readVerifiedDownload(await this.downloadStream(requestId, scope, options), "subject export download");
  }
}
