import type { AdminAuditEvent, AdminAuditListResponse, AdminReportingPackAuditListResponse } from "./admin-audit-calls.js";
export declare function describedAuditEvent(event: AdminAuditEvent): AdminAuditEvent;
export declare function describedAuditList(answer: AdminAuditListResponse): AdminAuditListResponse;
export declare function describedReportingPackEvents(answer: AdminReportingPackAuditListResponse): AdminReportingPackAuditListResponse;
