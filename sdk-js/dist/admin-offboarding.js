import { OffboardingCalls } from "./admin-offboarding-calls.js";
import { readVerifiedDownload } from "./download-stream.js";
import { apiPath } from "./request.js";
/**
 * OffboardingClient owns the offboarding schedule and one-off request
 * surfaces. Its types mirror the current admin-api JSON wire contract.
 */
export class OffboardingClient extends OffboardingCalls {
    constructor(request, downloadBinary) {
        super(request);
        this.downloadBinary = downloadBinary;
    }
    // downloadStream returns the bundle as it arrives, for a bundle too large to hold in memory.
    // Pass options.signal to stop the transfer.
    downloadStream(requestUuid, options) {
        return this.downloadBinary(apiPath("/admin/offboarding/requests/{requestUuid}/download", { requestUuid }), options);
    }
    // download returns authenticated bytes with verified checksum and length, up to 64 MiB.
    async download(requestUuid, options) {
        return readVerifiedDownload(await this.downloadStream(requestUuid, options), "offboarding download");
    }
}
