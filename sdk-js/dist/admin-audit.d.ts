import { type AdminAuditExportFormat, type AdminAuditListOptions, AuditCalls } from "./admin-audit-calls.js";
import type { CustdDownloadStream } from "./download-stream.js";
import { type ApiRequester, type RequestOptions } from "./request.js";
/** The audit export as it arrives, in the requested format, with the server's request id. */
export type AdminAuditExportResponse = CustdDownloadStream;
/** The audit trail, with its export as a stream because the server does not send its size. */
export declare class AdminAuditNamespace extends AuditCalls {
    private readonly download;
    constructor(request: ApiRequester, download: (path: string, options?: RequestOptions) => Promise<AdminAuditExportResponse>);
    /** Exports the events the filters match. */
    exportEvents(filters?: AdminAuditListOptions, format?: AdminAuditExportFormat): Promise<AdminAuditExportResponse>;
}
