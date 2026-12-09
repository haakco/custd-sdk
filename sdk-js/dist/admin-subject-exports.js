// SubjectExportClient owns per-tenant subject export requests. A downloaded
// bundle is the subject's personal data; it must not be logged or echoed into errors.
import { readVerifiedDownload } from "./download-stream.js";
function exportPath(requestId, action = "") {
    return `/subject-exports/${encodeURIComponent(requestId)}${action}`;
}
export class SubjectExportClient {
    constructor(request, downloadBinary) {
        this.request = request;
        this.downloadBinary = downloadBinary;
    }
    create(body, options) {
        return this.request("POST", "/subject-exports", body, options);
    }
    /** Lists the tenant's subject exports, newest first. The server default is 100; it accepts 1 to 1000. */
    async list(limit, options) {
        const query = limit === undefined ? "" : `?${new URLSearchParams({ limit: String(limit) })}`;
        const list = await this.request("GET", `/subject-exports${query}`, undefined, options);
        return { requests: list.requests ?? [] };
    }
    get(requestId, options) {
        return this.request("GET", exportPath(requestId), undefined, options);
    }
    /** Stops a queued or running export and returns its cancelled status. */
    cancel(requestId, options) {
        return this.request("POST", exportPath(requestId, "/cancel"), undefined, options);
    }
    /**
     * Returns one artifact of a completed export as it arrives, for a bundle too large to hold in memory;
     * scope names the artifact. An expired export answers 410: request a new export. Pass options.signal
     * to stop the transfer.
     */
    downloadStream(requestId, scope, options) {
        const query = new URLSearchParams({ scope });
        return this.downloadBinary(`${exportPath(requestId, "/download")}?${query}`, options);
    }
    /** Returns one artifact of a completed export with verified checksum and length, up to 64 MiB. */
    async download(requestId, scope, options) {
        return readVerifiedDownload(await this.downloadStream(requestId, scope, options), "subject export download");
    }
    /**
     * Restarts a stuck export. The route is system-admin only and names the owning tenant in companySlug;
     * without one the client's actingCompanySlug is sent.
     */
    async force(requestId, options = {}) {
        const { companySlug, ...requestOptions } = options;
        const query = companySlug ? `?${new URLSearchParams({ companySlug })}` : "";
        return this.request("POST", `${exportPath(requestId, "/force")}${query}`, undefined, requestOptions);
    }
}
