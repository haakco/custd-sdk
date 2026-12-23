import { type AdminAuditExportFormat, type AdminAuditListOptions, AuditCalls } from "./admin-audit-calls.js";
import type { CustdDownloadStream } from "./download-stream.js";
import { type ApiRequester, apiPath, type RequestOptions } from "./request.js";

/** The audit export as it arrives, in the requested format, with the server's request id. */
export type AdminAuditExportResponse = CustdDownloadStream;

/** The audit trail, with its export as a stream because the server does not send its size. */
export class AdminAuditNamespace extends AuditCalls {
  constructor(
    request: ApiRequester,
    private readonly download: (path: string, options?: RequestOptions) => Promise<AdminAuditExportResponse>,
  ) {
    super(request);
  }

  /** Exports the events the filters match. */
  async exportEvents(
    filters: AdminAuditListOptions = {},
    format: AdminAuditExportFormat = "json",
  ): Promise<AdminAuditExportResponse> {
    if (format !== "csv" && format !== "json") throw new Error("custd: audit export format must be csv or json");
    const query = {
      scope: filters.scope,
      companySlug: filters.companySlug,
      affectedTenantSlug: filters.affectedTenantSlug,
      since: filters.since,
      until: filters.until,
      actorKind: filters.actorKind,
      actorReference: filters.actorReference,
      action: filters.action,
      resourceType: filters.resourceType,
      resourceId: filters.resourceId,
      outcome: filters.outcome,
      correlationId: filters.correlationId,
      environmentId: filters.environmentId,
      changesOnly: filters.changesOnly || undefined,
      format,
    };
    return this.download(apiPath("/admin/audit/events/export", {}, query), filters);
  }
}
