import { AuditCalls } from "./admin-audit-calls.js";
import { apiPath } from "./request.js";
/** The audit trail, with its export as a stream because the server does not send its size. */
export class AdminAuditNamespace extends AuditCalls {
    constructor(request, download) {
        super(request);
        this.download = download;
    }
    /** Exports the events the filters match. */
    async exportEvents(filters = {}, format = "json") {
        if (format !== "csv" && format !== "json")
            throw new Error("custd: audit export format must be csv or json");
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
