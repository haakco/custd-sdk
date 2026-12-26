import type { OrgMember } from "../admin-auth-project-calls.js";
import type { FakeCustdRecordedRequest, FakeCustdResponse, FakeRecordedAuditEvent } from "./fake-custd.js";
export declare class FakeSteps2To6Router {
    private readonly now;
    private readonly getAuditEvents;
    private readonly membersByOrg;
    private readonly invitesByOrg;
    private readonly apiKeysByOrg;
    private readonly apiKeyByRaw;
    private readonly plans;
    private readonly orgPlans;
    private readonly flags;
    private readonly inboxBySub;
    private readonly prefsBySub;
    private readonly webhooksByOrg;
    private readonly deliveriesById;
    private readonly jobs;
    private readonly searchDocsByOrg;
    private readonly importsByOrg;
    private readonly pdfTemplates;
    private jobSigningSecret;
    private seq;
    constructor(now: () => number, getAuditEvents: () => FakeRecordedAuditEvent[]);
    private nextId;
    private nowIso;
    addOrgMember(orgId: string, member: OrgMember): void;
    handleAdminEnvironment(request: FakeCustdRecordedRequest, url: URL): FakeCustdResponse | null;
    /**
     * A server must name the person acting on members, invitations and keys. A key cannot do more than a
     * seeded member holds; a person this fake was not told about is trusted.
     */
    private refuseActor;
    private handleAdminOrg;
    handleNotifications(request: FakeCustdRecordedRequest, url: URL): FakeCustdResponse | null;
    private routeNotify;
    private deferNotifyForQuietHours;
    private dispatchNotifyImmediate;
    private insertInApp;
    private handleWebhooks;
    handleProcessing(request: FakeCustdRecordedRequest, url: URL): FakeCustdResponse | null;
    private handlePdf;
    private handleProcessingOrg;
}
