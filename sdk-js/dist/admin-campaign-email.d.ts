/**
 * Campaign email: published revisions and their rendering, scheduled runs, recipient permission, and
 * the welcome journey (welcome then reminder) driven by confirmed signups and activations.
 */
import type { CampaignEmailSelection } from "./admin-email-relay.js";
import type { RequestOptions } from "./index.js";
type AdminRequester = <T>(method: string, path: string, body?: unknown, options?: RequestOptions) => Promise<T>;
type APIRequester = <T>(method: string, path: string, body?: unknown, options?: RequestOptions) => Promise<T>;
/** A published, immutable campaign revision. artifactJson is the campaign artifact as text. */
export type CampaignEmailRevision = {
    revision: string;
    artifactJson: string;
    publishedAt: string;
};
export type CampaignEmailRevisionPublishRequest = {
    revision: string;
    artifactJson: string;
};
export type CampaignEmailSignupForm = {
    enabled: boolean;
    url?: string;
};
export type CampaignAudienceList = {
    uuid: string;
    name: string;
    createdAt: string;
    signupUrl?: string;
};
export type CampaignAudienceListResponse = {
    lists: CampaignAudienceList[];
};
export type CampaignAudienceListCreateRequest = {
    name: string;
};
export type CampaignContactField = {
    key: string;
    label: string;
    type: "text" | "integer" | "boolean" | "date";
};
export type CampaignContactFieldList = {
    fields: CampaignContactField[];
};
export type CampaignContactValue = {
    key: string;
} & ({
    text: string;
} | {
    integer: number;
} | {
    boolean: boolean;
} | {
    date: string;
});
export type CampaignAudienceSegmentDraft = {
    name: string;
    audienceListId: string;
    predicates: CampaignContactValue[];
};
export type CampaignAudienceSegment = CampaignAudienceSegmentDraft & {
    uuid: string;
};
export type CampaignAudienceSegmentList = {
    segments: CampaignAudienceSegment[];
};
export type CampaignContactProfileUpdate = {
    email: string;
    values: CampaignContactValue[];
};
export type CampaignContactProfile = {
    uuid: string;
    email: string;
};
export type CampaignContactProfileDetail = CampaignContactProfile & {
    values: CampaignContactValue[];
};
export type CampaignContactCSVRefusal = {
    row: number;
    field?: string;
    reason: string;
};
export type CampaignContactCSVImport = {
    imported: number;
    refusals: CampaignContactCSVRefusal[];
};
export type CampaignContactCSVExport = {
    content: Uint8Array;
    nextAfter: string;
};
export declare class CampaignContactCSVImportError extends Error {
    readonly result: CampaignContactCSVImport;
    readonly name = "CampaignContactCSVImportError";
    constructor(result: CampaignContactCSVImport);
}
export type CampaignContactCSVRequester = (method: "GET" | "POST", path: string, body?: Uint8Array) => Promise<Response>;
export type PublishOwnedCampaignEmailRevisionRequest = {
    artifactJson: string;
    ownerSubject: string;
    revision: string;
};
export type PreviewOwnedCampaignEmailRevisionRequest = {
    ownerSubject: string;
    slots: Record<string, string>;
};
export type CampaignDraftSource = {
    sourceFormat: string;
    markup: string;
    subject: string;
    previewText: string;
    text: string;
    variables: Record<string, string>;
};
/** The mail one sending connection carries: newsletters (a bulk key) or receipts. */
export type SendingStream = "campaign" | "transactional";
/** The sender and send-only key for one stream. Custd stores the token encrypted and never returns it. */
export type SendingConnectionRequest = {
    from: string;
    token: string;
};
export type PreviewOwnedCampaignEmailDraftRequest = {
    ownerSubject: string;
    source: CampaignDraftSource;
    values: Record<string, string>;
};
export type CampaignDraftPreviewContent = {
    subject: string;
    html: string;
    text: string;
};
export type CampaignDraftPublication = {
    revision: string;
    artifactJson: string;
};
export type CampaignDraftPreviewResult = {
    preview: CampaignDraftPreviewContent;
    publication: CampaignDraftPublication;
};
export type CampaignEmailRenderRequest = {
    slots: Record<string, string>;
};
export type CampaignEmailRenderResult = {
    companyUuid: string;
    companySlug: string;
    subject: string;
    html: string;
    text: string;
};
export type CampaignEmailRunScheduleRequest = {
    /** The caller-chosen run UUID, so a retried schedule is the same run. */
    id: string;
    campaign: CampaignEmailSelection;
    recipients: string[];
    scheduledAt: string;
    audienceDigest?: string;
    audienceListId?: string;
};
export type CampaignEmailRunRecipientStatus = {
    position: number;
    state: string;
    deliveryUuid?: string;
    reason?: string;
};
export type CampaignEmailRunStatus = {
    id: string;
    revision: string;
    scheduledAt: string;
    cancelledAt?: string;
    recipients: number;
    pending: number;
    processing: number;
    sent: number;
    failed: number;
    excluded: number;
    cancelled: number;
    deliveries: CampaignEmailRunRecipientStatus[];
};
export type CampaignEmailRecipient = {
    email: string;
};
export type CampaignEmailConfirmation = {
    email: string;
    confirmedAt: string;
    source: string;
    evidenceRef: string;
};
export type CampaignEmailPermission = {
    eligible: boolean;
    confirmedAt?: string;
    withdrawnAt?: string;
};
export type CampaignWelcomeDefinition = {
    version: string;
    welcome: CampaignEmailSelection;
    reminder: CampaignEmailSelection;
};
/** Pauses the welcome journey when true and resumes it when false. */
export type CampaignWelcomePause = {
    paused: boolean;
};
export type CampaignWelcomeState = {
    version: string;
    paused: boolean;
};
export type CampaignWelcomeSignup = {
    contactId: string;
    email: string;
    confirmedAt: string;
    evidenceRef: string;
    evidenceSource: string;
};
export type CampaignWelcomeActivation = {
    contactId: string;
    activatedAt: string;
};
export type CampaignWelcomeEnrollment = {
    contactId: string;
    version?: string;
    welcomeRunId?: string;
    reminderRunId?: string;
    earliestReminderAt?: string;
    activatedAt?: string;
};
export declare class CampaignEmailAdminClient {
    private readonly request;
    private readonly apiRequest;
    private readonly csvRequest?;
    constructor(request: AdminRequester, apiRequest: APIRequester, csvRequest?: CampaignContactCSVRequester | undefined);
    getSignupForm(companySlug: string): Promise<CampaignEmailSignupForm>;
    setSignupForm(companySlug: string, enabled: boolean): Promise<CampaignEmailSignupForm>;
    listAudienceLists(companySlug: string): Promise<CampaignAudienceListResponse>;
    createAudienceList(companySlug: string, body: CampaignAudienceListCreateRequest): Promise<CampaignAudienceList>;
    listAudienceSegments(companySlug: string): Promise<CampaignAudienceSegmentList>;
    createAudienceSegment(companySlug: string, body: CampaignAudienceSegmentDraft): Promise<CampaignAudienceSegment>;
    listContactFields(companySlug: string): Promise<CampaignContactFieldList>;
    createContactField(companySlug: string, body: CampaignContactField): Promise<CampaignContactField>;
    upsertContactProfile(companySlug: string, body: CampaignContactProfileUpdate): Promise<CampaignContactProfile>;
    getContactProfile(companySlug: string, profileId: string): Promise<CampaignContactProfileDetail>;
    importContactsCSV(companySlug: string, content: Uint8Array): Promise<CampaignContactCSVImport>;
    exportContactsCSV(companySlug: string, after?: string): Promise<CampaignContactCSVExport>;
    private requestCSV;
    createRevision(body: CampaignEmailRevisionPublishRequest, companySlug?: string): Promise<CampaignEmailRevision>;
    getRevision(revision: string, companySlug?: string): Promise<CampaignEmailRevision>;
    renderRevision(revision: string, body: CampaignEmailRenderRequest): Promise<CampaignEmailRenderResult>;
    previewRevision(revision: string, body: CampaignEmailRenderRequest, companySlug?: string): Promise<CampaignEmailRenderResult>;
    startRun(body: CampaignEmailRunScheduleRequest, companySlug?: string): Promise<CampaignEmailRunStatus>;
    getRun(runId: string, companySlug?: string): Promise<CampaignEmailRunStatus>;
    cancelRun(runId: string, companySlug?: string): Promise<CampaignEmailRunStatus>;
    checkPermission(body: CampaignEmailRecipient, companySlug?: string): Promise<CampaignEmailPermission>;
    confirmPermission(body: CampaignEmailConfirmation, companySlug?: string): Promise<CampaignEmailPermission>;
    withdrawPermission(body: CampaignEmailRecipient, companySlug?: string): Promise<CampaignEmailPermission>;
    putWelcomeDefinition(body: CampaignWelcomeDefinition, companySlug?: string): Promise<CampaignWelcomeState>;
    setWelcomePaused(body: CampaignWelcomePause, companySlug?: string): Promise<CampaignWelcomeState>;
    recordWelcomeConfirmedSignup(body: CampaignWelcomeSignup, companySlug?: string): Promise<CampaignWelcomeEnrollment>;
    recordWelcomeActivation(body: CampaignWelcomeActivation, companySlug?: string): Promise<CampaignWelcomeEnrollment>;
    getWelcomeContact(contactId: string, companySlug?: string): Promise<CampaignWelcomeEnrollment>;
    private run;
}
export {};
