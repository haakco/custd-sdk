/**
 * Campaign email: published revisions and their rendering, scheduled runs, recipient permission, and
 * the email journeys that contacts follow.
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
/** One published email for a list or a saved segment. Set one of `audienceListId` and `audienceSegmentId`. */
export type CampaignNewsletterRequest = {
    /** Your UUID for the newsletter. Sending the same request again does nothing. */
    id: string;
    /** Up to seven days ahead. A past time sends now. */
    scheduledAt: string;
    campaign: CampaignEmailRunScheduleRequest["campaign"];
    audienceListId?: string;
    audienceSegmentId?: string;
};
/** One newsletter and how its emails are doing. `excluded` contacts may not be emailed. */
export type CampaignNewsletter = Omit<CampaignEmailRunStatus, "deliveries">;
/** The latest newsletters, newest first. */
export type CampaignNewsletterList = {
    newsletters: CampaignNewsletter[];
};
export type CampaignJourneyEntryKind = "signup" | "event" | "segment";
/** Which contacts start a journey. */
export type CampaignJourneyEntry = {
    kind: CampaignJourneyEntryKind;
    /** Omit for the default subscription or a segment. */
    audienceListId?: string;
    /** Set when kind is `event`. */
    event?: string;
    /** Set when kind is `segment`. */
    segmentId?: string;
};
export type CampaignJourneyStepKind = "send" | "wait" | "condition" | "exit";
/** One step of a journey. Steps run in order. */
export type CampaignJourneyStep = {
    id: string;
    kind: CampaignJourneyStepKind;
    email?: CampaignEmailSelection;
    /** A second version to compare. Half the contacts get it. */
    emailB?: CampaignEmailSelection;
    /** Hours from when the email before it was sent. */
    waitHours?: number;
    /** Meets a condition when the contact has had this event since starting the journey. */
    event?: string;
    segmentId?: string;
    /** The later step to go to when a condition is not met. Omit to end the journey. */
    otherwise?: string;
};
export type CampaignJourneyDefinition = {
    entry: CampaignJourneyEntry;
    /** The event that ends the journey as a success. */
    goal?: string;
    steps: CampaignJourneyStep[];
};
export type CampaignJourneyDraft = {
    name: string;
    definition: CampaignJourneyDefinition;
};
/** A journey's contact counts. `completed` excludes those who reached the goal. */
export type CampaignJourneyContacts = {
    active: number;
    completed: number;
    goal: number;
    withdrawn: number;
    failed: number;
};
/** One email version's results. Add linkQuery to its links so Site Insights counts the visits. */
export type CampaignJourneyEmail = {
    stepId: string;
    version: "a" | "b";
    sent: number;
    goals: number;
    linkQuery: string;
};
export type CampaignJourney = CampaignJourneyDraft & {
    uuid: string;
    version: number;
    /** False before the first start and while paused. */
    running: boolean;
    startedAt?: string;
    contacts: CampaignJourneyContacts;
    emails: CampaignJourneyEmail[];
};
export type CampaignJourneyList = {
    journeys: CampaignJourney[];
};
/** Starts or resumes a journey when true and pauses it when false. */
export type CampaignJourneyRunRequest = {
    running: boolean;
};
/** Something a contact did in your application. id is your UUID for it. */
export type CampaignContactEvent = {
    id: string;
    email: string;
    name: string;
    occurredAt: string;
};
/** recorded is false when the event id was already reported. */
export type CampaignContactEventReceipt = {
    recorded: boolean;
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
    listNewsletters(companySlug: string): Promise<CampaignNewsletterList>;
    /** Sends a newsletter to the confirmed subscribers of a list or segment. */
    scheduleNewsletter(companySlug: string, body: CampaignNewsletterRequest): Promise<CampaignNewsletter>;
    /** Stops the emails that have not been handed over yet. */
    cancelNewsletter(companySlug: string, newsletterId: string): Promise<CampaignNewsletter>;
    listJourneys(companySlug: string): Promise<CampaignJourneyList>;
    /** Adds a journey. It stays stopped until runJourney starts it. */
    createJourney(companySlug: string, body: CampaignJourneyDraft): Promise<CampaignJourney>;
    /** Gives a journey a new version. */
    saveJourney(companySlug: string, journeyId: string, body: CampaignJourneyDraft): Promise<CampaignJourney>;
    /** Starts, resumes or pauses a journey. */
    runJourney(companySlug: string, journeyId: string, body: CampaignJourneyRunRequest): Promise<CampaignJourney>;
    /**
     * Reports what a contact did in your application. A client using a machine credential with
     * events.write can call it, and repeating an event id is safe.
     */
    recordContactEvent(companySlug: string, body: CampaignContactEvent): Promise<CampaignContactEventReceipt>;
    private run;
}
export {};
