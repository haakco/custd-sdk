import { SubjectExportCalls } from "./admin-subject-export-calls.js";
import { readVerifiedDownload } from "./download-stream.js";
import { apiPath } from "./request.js";
/**
 * SubjectExportClient owns per-tenant subject export requests. A downloaded
 * bundle is the subject's personal data; it must not be logged or echoed into errors.
 */
export class SubjectExportClient extends SubjectExportCalls {
    constructor(request, downloadBinary) {
        super(request);
        this.downloadBinary = downloadBinary;
    }
    /**
     * Returns one artifact of a completed export as it arrives, for a bundle too large to hold in memory;
     * scope names the artifact. An expired export answers 410: request a new export. Pass options.signal
     * to stop the transfer.
     */
    downloadStream(requestId, scope, options) {
        return this.downloadBinary(apiPath("/admin/subject-exports/{requestId}/download", { requestId }, { scope }), options);
    }
    /** Returns one artifact of a completed export with verified checksum and length, up to 64 MiB. */
    async download(requestId, scope, options) {
        return readVerifiedDownload(await this.downloadStream(requestId, scope, options), "subject export download");
    }
}
