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
    private previousJobSigningSecret?;
    private previousJobSigningSecretExpiresAtMs?;
    private seq;
    constructor(now: () => number, getAuditEvents: () => FakeRecordedAuditEvent[]);
    private nextId;
    private nowIso;
    private jobSigningSecretResponse;
    addOrgMember(orgId: string, member: OrgMember): void;
    handleAdminEnvironment(request: FakeCustdRecordedRequest, url: URL): FakeCustdResponse | null;
    /**
     * A server must name the person acting on members, invitations and keys. Team writes require an
     * active organisation member who can manage the team (administrator or holding `team.manage` /
     * `*`), bounded by their highest built-in role rank. A key cannot do more than a seeded member
     * holds; a person this fake was not told about is trusted for keys.
     */
    private refuseActor;
    private refuseTeamWrite;
    private refuseTeamPrivilegeEscalation;
    private handleAdminOrg;
    handleNotifications(request: FakeCustdRecordedRequest, url: URL): FakeCustdResponse | null;
    /** Puts a durable job in a status that only Custd's runner sets. */
    setJobStatus(jobId: string, status: string): void;
    private enqueueJob;
    private cancelJob;
    private retryJob;
    private rotateJobSigningSecret;
    private routeNotify;
    private deferNotifyForQuietHours;
    private dispatchNotifyImmediate;
    private insertInApp;
    private handleWebhooks;
    handleProcessing(request: FakeCustdRecordedRequest, url: URL): FakeCustdResponse | null;
    private handlePdf;
    private handleProcessingOrg;
}
