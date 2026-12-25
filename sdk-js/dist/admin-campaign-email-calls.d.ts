import { type ApiRequester, type ApiResponder, type RequestOptions } from "./request.js";
import type { CampaignEmailRenderResult, CampaignEmailRevision, CampaignEmailSelection, CompanyDomainRecord } from "./shared-types.js";
/** Crm connector. */
export type CampaignCRMConnector = {
    uuid: string;
    name: string;
    endpointUrl: string;
    authHeaderName: string;
    hasCredential: boolean;
    fieldMapping: Record<string, string>;
    enabled: boolean;
    createdAt: string;
    updatedAt: string;
    revokedAt?: string;
};
/** Crm connector list. */
export type CampaignCRMConnectorList = {
    connectors: CampaignCRMConnector[];
};
/** Crm connector request. */
export type CampaignCRMConnectorRequest = {
    name: string;
    endpointUrl: string;
    authHeaderName?: string;
    clearCredential?: boolean;
    /** Secret: never log it. */
    credential?: string;
    enabled?: boolean;
    fieldMapping?: Record<string, string>;
};
/** Crm sync delivery. */
export type CampaignCRMSyncDelivery = {
    uuid: string;
    connectorId: string;
    idempotencyKey: string;
    email: string;
    payloadHash: string;
    state: CampaignCRMSyncDeliveryState;
    createdAt: string;
    updatedAt: string;
    attemptCount: number;
    journeyId?: string;
    lastErrorClass?: string;
    lastStatus?: number;
    stepId?: string;
};
/** Crm sync delivery list. */
export type CampaignCRMSyncDeliveryList = {
    deliveries: CampaignCRMSyncDelivery[];
};
/** Crm sync delivery state. */
export type CampaignCRMSyncDeliveryState = "pending" | "sent" | "failed" | "revoked";
/** Crm sync request. */
export type CampaignCRMSyncRequest = {
    email: string;
    idempotencyKey?: string;
};
/** Campaign audience list create body. */
export type CampaignAudienceListCreateRequest = {
    /** Stable name for this company-owned audience list. 1 to 100 characters. */
    name: string;
};
/** Campaign audience list output. */
export type CampaignAudienceList = {
    uuid: string;
    name: string;
    createdAt: string;
    /** Shareable list signup form when campaign signup is enabled. */
    signupUrl?: string;
};
/** Campaign audience list response. */
export type CampaignAudienceListResponse = {
    lists: CampaignAudienceList[];
};
/** Campaign contact event. */
export type CampaignContactEvent = {
    /** The application's UUID for this event. */
    id: string;
    email: string;
    name: string;
    occurredAt: string;
};
/** Campaign contact event receipt. */
export type CampaignContactEventReceipt = {
    /** False when this event ID was already reported. */
    recorded: boolean;
};
/** Campaign contact field. */
export type CampaignContactField = {
    key: string;
    label: string;
    type: CampaignContactFieldType;
};
/** Campaign contact field type. */
export type CampaignContactFieldType = "text" | "integer" | "boolean" | "date";
/** Campaign contact fields. */
export type CampaignContactFieldList = {
    fields: CampaignContactField[];
};
/** Campaign contact import refusal. */
export type CampaignContactCSVRefusal = {
    row: number;
    reason: string;
    field?: string;
};
/** Campaign contact import result. */
export type CampaignContactCSVImport = {
    imported: number;
    refusals: CampaignContactCSVRefusal[];
};
/** Campaign contact profile. */
export type CampaignContactProfile = {
    uuid: string;
    email: string;
};
/** Campaign contact profile detail. */
export type CampaignContactProfileDetail = {
    uuid: string;
    email: string;
    values: CampaignContactValue[];
};
/** Campaign contact profile update. */
export type CampaignContactProfileUpdate = {
    email: string;
    values?: CampaignContactValue[];
};
/** Campaign contact value. */
export type CampaignContactValue = {
    /** Key of an existing contact field. Include exactly one value matching its type. */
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
/** Campaign journey. */
export type CampaignJourney = {
    uuid: string;
    name: string;
    version: number;
    /** False before it is first started and while it is paused. */
    running: boolean;
    definition: CampaignJourneyDefinition;
    contacts: CampaignJourneyContacts;
    /** How each email in the current version is doing. */
    emails: CampaignJourneyEmail[];
    startedAt?: string;
};
/** Campaign journey contacts. */
export type CampaignJourneyContacts = {
    active: number;
    /** Reached the end without the goal. */
    completed: number;
    /** Reached the goal. */
    goal: number;
    /** Unsubscribed, or their subscription changed. */
    withdrawn: number;
    /** An email could not be sent. */
    failed: number;
};
/** Campaign journey definition. */
export type CampaignJourneyDefinition = {
    entry: CampaignJourneyEntry;
    steps: CampaignJourneyStep[];
    /** The event that ends the journey as a success. */
    goal?: string;
};
/** Campaign journey draft. */
export type CampaignJourneyDraft = {
    name: string;
    definition: CampaignJourneyDefinition;
};
/** Campaign journey email. */
export type CampaignJourneyEmail = {
    stepId: string;
    version: CampaignJourneyEmailVersion;
    sent: number;
    /** Contacts who reached the goal after being sent it. */
    goals: number;
    /** Add this to links in the email, so Site Insights counts the visits they bring. */
    linkQuery: string;
};
/** Campaign journey email version. */
export type CampaignJourneyEmailVersion = "a" | "b";
/** Campaign journey entry. */
export type CampaignJourneyEntry = {
    kind: CampaignJourneyEntryKind;
    /** Omit for the default subscription, or for a segment. */
    audienceListId?: string;
    /** The event that starts the journey, when kind is event. */
    event?: string;
    /** Minimum lead score that starts the journey, when kind is score. */
    minScore?: number;
    /** The segment that starts the journey, when kind is segment. */
    segmentId?: string;
};
/** Campaign journey entry kind. */
export type CampaignJourneyEntryKind = "signup" | "event" | "segment" | "score";
/** Campaign journey list. */
export type CampaignJourneyList = {
    journeys: CampaignJourney[];
};
/** Campaign journey run request. */
export type CampaignJourneyRunRequest = {
    running: boolean;
};
/** Campaign journey step. */
export type CampaignJourneyStep = {
    /** A short name, unique in the journey, such as reminder. */
    id: string;
    kind: CampaignJourneyStepKind;
    /** CRM connector UUID targeted by a sync_crm step. */
    connectorId?: string;
    /** The published email a send step sends. */
    email?: CampaignEmailSelection;
    /** A second version to compare. Half the contacts are sent it instead. */
    emailB?: CampaignEmailSelection;
    /** A condition met when the contact has had this event since starting. */
    event?: string;
    /** Body posted to Slack by a notify_slack step. */
    messageBody?: string;
    /** Title posted to Slack by a notify_slack step. */
    messageTitle?: string;
    /** A condition met when the contact's lead score is at least this value. */
    minScore?: number;
    /** The later step to go to when a condition is not met. Omit to end. */
    otherwise?: string;
    /** A condition met when the contact is in this segment. */
    segmentId?: string;
    /** How long a wait step waits, from when the email before it was sent. */
    waitHours?: number;
    /** Event name delivered to signed webhooks by a notify_webhook step. */
    webhookEvent?: string;
};
/** Campaign journey step kind. */
export type CampaignJourneyStepKind = "send" | "wait" | "condition" | "exit" | "notify_slack" | "notify_webhook" | "sync_crm";
/** Campaign newsletter. */
export type CampaignNewsletter = {
    id: string;
    scheduledAt: string;
    revision: string;
    recipients: number;
    /** Contacts left out because they may not be emailed. */
    excluded: number;
    pending: number;
    processing: number;
    sent: number;
    failed: number;
    cancelled: number;
    cancelledAt?: string;
};
/** Campaign newsletter list. */
export type CampaignNewsletterList = {
    newsletters: CampaignNewsletter[];
};
/** Campaign newsletter request. */
export type CampaignNewsletterRequest = {
    /** Your UUID. Sending the same request again does nothing. */
    id: string;
    /** Up to seven days ahead. A past time sends now. */
    scheduledAt: string;
    campaign: CampaignEmailSelection;
    /** Confirmed subscribers of this list. */
    audienceListId?: string;
    /** Subscribers in this segment. */
    audienceSegmentId?: string;
};
/** Campaign render request. */
export type CampaignEmailRenderRequest = {
    slots: Record<string, string>;
};
/** Campaign run recipient status. */
export type CampaignEmailRunRecipientStatus = {
    position: number;
    state: string;
    deliveryUuid?: string;
    reason?: string;
};
/** Campaign run schedule request. */
export type CampaignEmailRunScheduleRequest = {
    id: string;
    scheduledAt: string;
    campaign: CampaignEmailSelection;
    audienceDigest?: string;
    audienceListId?: string;
    audienceSegmentId?: string;
    /** Required unless audienceSegmentId supplies the candidate audience. At most 25 items. */
    recipients?: string[];
};
/** Campaign run status. */
export type CampaignEmailRunStatus = {
    id: string;
    scheduledAt: string;
    revision: string;
    recipients: number;
    excluded: number;
    deliveries: CampaignEmailRunRecipientStatus[];
    pending: number;
    processing: number;
    sent: number;
    failed: number;
    cancelled: number;
    cancelledAt?: string;
};
/** Campaign segment. */
export type CampaignAudienceSegment = {
    uuid: string;
    name: string;
    audienceListId: string;
    predicates: CampaignContactValue[];
};
/** Campaign segment draft. */
export type CampaignAudienceSegmentDraft = {
    /** 1 to 100 characters. */
    name: string;
    audienceListId: string;
    /** 1 to 100 items. */
    predicates: CampaignContactValue[];
};
/** Campaign segments. */
export type CampaignAudienceSegmentList = {
    segments: CampaignAudienceSegment[];
};
/** Campaign signup form state. */
export type CampaignEmailSignupForm = {
    enabled: boolean;
    url?: string;
};
/** Campaign tracking counts. */
export type CampaignTrackingCounts = {
    humanOpens: number;
    automatedOpens: number;
    humanClicks: number;
    automatedClicks: number;
};
/** Campaign tracking settings. */
export type CampaignTrackingSettings = {
    trackingEnabled: boolean;
    openTrackingEnabled: boolean;
    clickTrackingEnabled: boolean;
    brandedBaseUrl: string;
    archiveEnabled: boolean;
    archiveRetentionDays: number;
    operatorArchiveAllowed: boolean;
    updatedAt?: string;
};
/** Campaign tracking settings request. */
export type CampaignTrackingSettingsRequest = {
    archiveRetentionDays: number;
    /** Omitted means false. */
    archiveEnabled?: boolean;
    brandedBaseUrl?: string;
    /** Omitted means false. */
    clickTrackingEnabled?: boolean;
    /** Omitted means false. */
    openTrackingEnabled?: boolean;
    /** Omitted means false. */
    trackingEnabled?: boolean;
};
/** Campaign tracking step summary. */
export type CampaignTrackingStepSummary = {
    stepId: string;
    counts: CampaignTrackingCounts;
    emailVersion?: string;
};
/** Campaign tracking summary. */
export type CampaignTrackingSummary = {
    counts: CampaignTrackingCounts;
    byStep?: CampaignTrackingStepSummary[];
    deliveryUuid?: string;
    journeyId?: string;
    runId?: string;
};
/** Confirmation. */
export type CampaignEmailConfirmation = {
    confirmedAt: string;
    /** At most 100 characters. */
    source: string;
    /** At most 200 characters. */
    evidenceRef: string;
    /** At most 254 characters. */
    email: string;
};
/** Contact lead score. */
export type CampaignContactLeadScore = {
    email: string;
    score: number;
    updatedAt: string;
};
/** Contact lead score list. */
export type CampaignLeadScoreList = {
    scores: CampaignContactLeadScore[];
};
/** Email address check request. */
export type CampaignEmailAddressCheckRequest = {
    addresses: string[];
};
/** Email address check response. */
export type CampaignEmailAddressCheckResponse = {
    results: CampaignEmailAddressCheckResult[];
};
/** Email address check result. */
export type CampaignEmailAddressCheckResult = {
    input: string;
    status: CampaignEmailAddressCheckStatus;
    reason: CampaignEmailAddressCheckReason;
    isRole: boolean;
    checkedAt: string;
    normalizedEmail?: string;
};
/** Email address check result reason. */
export type CampaignEmailAddressCheckReason = "mx_found" | "a_record_fallback" | "syntax" | "reserved_domain" | "null_mx" | "domain_not_found" | "no_mail_route" | "unroutable_mx" | "dns_lookup_unavailable";
/** Email address check result status. */
export type CampaignEmailAddressCheckStatus = "valid" | "invalid" | "unknown";
/** Inbound email domain. */
export type CampaignInboundEmailDomain = {
    uuid: string;
    domain: string;
    emitContactEvent: boolean;
    deliverWebhook: boolean;
    retentionDays: number;
    createdAt: string;
    updatedAt: string;
    /** The company domain that covers the reply domain, or the one to prove. */
    companyDomain?: string;
    /** Publish once; it proves the company domain and all under it. */
    proofRecord?: CompanyDomainRecord;
    revokedAt?: string;
    verifiedAt?: string;
};
/** Inbound email domain create request. */
export type CampaignInboundEmailDomainCreateRequest = {
    domain: string;
    deliverWebhook?: boolean;
    emitContactEvent?: boolean;
    retentionDays?: number;
};
/** Inbound email domain list. */
export type CampaignInboundEmailDomainList = {
    domains: CampaignInboundEmailDomain[];
};
/** Inbound email erase request. */
export type CampaignInboundEmailEraseRequest = {
    email?: string;
    messageUuid?: string;
};
/** Inbound email erase response. */
export type CampaignInboundEmailEraseResponse = {
    deleted: number;
};
/** Lead score rule. */
export type CampaignLeadScoreRule = {
    uuid: string;
    name: string;
    enabled: boolean;
    triggerKind: CampaignLeadScoreTriggerKind;
    points: number;
    createdAt: string;
    updatedAt: string;
    booleanValue?: boolean;
    dateValue?: string;
    eventName?: string;
    fieldKey?: string;
    fieldType?: CampaignLeadScoreRuleFieldType;
    integerValue?: number;
    maxPerContact?: number;
    textValue?: string;
};
/** Lead score rule field type. */
export type CampaignLeadScoreRuleFieldType = "text" | "integer" | "boolean" | "date";
/** Lead score rule list. */
export type CampaignLeadScoreRuleList = {
    rules: CampaignLeadScoreRule[];
};
/** Lead score rule request. */
export type CampaignLeadScoreRuleRequest = {
    name: string;
    triggerKind: CampaignLeadScoreTriggerKind;
    points: number;
    booleanValue?: boolean;
    dateValue?: string;
    enabled?: boolean;
    eventName?: string;
    fieldKey?: string;
    fieldType?: CampaignLeadScoreRuleRequestFieldType;
    integerValue?: number;
    maxPerContact?: number;
    textValue?: string;
};
/** Lead score rule request field type. */
export type CampaignLeadScoreRuleRequestFieldType = "text" | "integer" | "boolean" | "date";
/** Lead score rule request trigger kind. */
export type CampaignLeadScoreTriggerKind = "event" | "field";
/** Notification message archive detail. */
export type CampaignMessageArchiveDetail = {
    html: string;
    text: string;
    deliveryUuid: string;
    messageUuid: string;
    templateId: string;
    recipientEmail: string;
    fromAddress: string;
    subject: string;
    compressedBytes: number;
    sentAt: string;
    expiresAt: string;
};
/** Notification message archive erase request. */
export type CampaignMessageArchiveEraseRequest = {
    deliveryUuid?: string;
    recipientEmail?: string;
};
/** Notification message archive erase response. */
export type CampaignMessageArchiveEraseResponse = {
    erasedCount: number;
};
/** Notification message archive item. */
export type CampaignMessageArchiveItem = {
    deliveryUuid: string;
    messageUuid: string;
    templateId: string;
    recipientEmail: string;
    fromAddress: string;
    subject: string;
    compressedBytes: number;
    sentAt: string;
    expiresAt: string;
};
/** Notification message archive list. */
export type CampaignMessageArchiveList = {
    items: CampaignMessageArchiveItem[];
};
/** Permission. */
export type CampaignEmailPermission = {
    eligible: boolean;
    confirmedAt?: string;
    withdrawnAt?: string;
};
/** Publish campaign email revision request. */
export type CampaignEmailRevisionPublishRequest = {
    revision: string;
    /** At most 600000 characters. */
    artifactJson: string;
};
/** Recipient. */
export type CampaignEmailRecipient = {
    /** At most 254 characters. */
    email: string;
};
/** Campaign confirmation queued. */
export type CampaignConfirmationQueued = {
    queued: boolean;
};
/** Campaign confirmation request. */
export type CampaignConfirmationRequest = {
    /** The address to send the confirmation link to. At most 254 characters. */
    email: string;
};
/** What `exportContactsCSV` returns. */
export type CampaignContactCSVExport = {
    /** The file. */
    content: Uint8Array;
    /** Send it back to read on; empty at the end. */
    nextAfter: string;
};
/** What `listCRMSyncDeliveries` asks for. */
export type CampaignCRMSyncDeliveryListFilter = {
    /** Optional maximum number of deliveries to return (default 100, max 500). 1 to 500. */
    limit?: number;
};
/** What `listLeadScores` asks for. */
export type CampaignLeadScoreListFilter = {
    /** Optional contact email filter. */
    email?: string;
    /** Optional maximum number of scores to return (default 100, max 500). 1 to 500. */
    limit?: number;
};
/** What `getTrackingMetrics` asks for. */
export type CampaignTrackingMetricsFilter = {
    /** Optional delivery UUID filter. */
    deliveryUuid?: string;
    /** Optional campaign run UUID filter. */
    runId?: string;
    /** Optional email journey UUID filter. */
    journeyId?: string;
};
/** What `listMessageArchives` asks for. */
export type CampaignMessageArchiveFilter = {
    /** Optional recipient email filter. */
    recipient?: string;
    /** Optional delivery UUID filter. */
    deliveryUuid?: string;
};
/** Campaign email: revisions, runs, contacts, journeys, CRM and delivery. */
export declare class CampaignEmailCalls {
    protected readonly request: ApiRequester;
    protected readonly respond: ApiResponder;
    constructor(request: ApiRequester, respond: ApiResponder);
    /** Check current campaign email permission. */
    checkPermission(body: CampaignEmailRecipient, companySlug?: string, options?: RequestOptions): Promise<CampaignEmailPermission>;
    /** Record an existing verified campaign opt-in. */
    confirmPermission(body: CampaignEmailConfirmation, companySlug?: string, options?: RequestOptions): Promise<CampaignEmailPermission>;
    /** Withdraw permission to send campaign email. */
    withdrawPermission(body: CampaignEmailRecipient, companySlug?: string, options?: RequestOptions): Promise<CampaignEmailPermission>;
    /** Publish a trusted-build email campaign artifact. */
    createRevision(body: CampaignEmailRevisionPublishRequest, companySlug?: string, options?: RequestOptions): Promise<CampaignEmailRevision>;
    /**
     * Read an exact email campaign artifact revision.
     * @param revision Exact SHA-256 revision to read.
     */
    getRevision(revision: string, companySlug?: string, options?: RequestOptions): Promise<CampaignEmailRevision>;
    /**
     * Preview a published email campaign revision.
     * @param revision Exact published revision digest.
     */
    previewRevision(revision: string, body: CampaignEmailRenderRequest, companySlug?: string, options?: RequestOptions): Promise<CampaignEmailRenderResult>;
    /**
     * Render a published email campaign revision.
     * @param revision Exact published revision digest.
     */
    renderRevision(revision: string, body: CampaignEmailRenderRequest, options?: RequestOptions): Promise<CampaignEmailRenderResult>;
    /** Schedule a pinned campaign run. */
    startRun(body: CampaignEmailRunScheduleRequest, companySlug?: string, options?: RequestOptions): Promise<CampaignEmailRunStatus>;
    /** Inspect campaign run progress. */
    getRun(runId: string, companySlug?: string, options?: RequestOptions): Promise<CampaignEmailRunStatus>;
    /** Cancel pending campaign delivery. */
    cancelRun(runId: string, companySlug?: string, options?: RequestOptions): Promise<CampaignEmailRunStatus>;
    /** Save a campaign contact profile and supplied field values. */
    upsertContactProfile(companySlug: string, body: CampaignContactProfileUpdate, options?: RequestOptions): Promise<CampaignContactProfile>;
    /** Report something a contact did, for email journeys. */
    recordContactEvent(companySlug: string, body: CampaignContactEvent, options?: RequestOptions): Promise<CampaignContactEventReceipt>;
    /**
     * Export a page of campaign contact profiles as CSV.
     * @param after Pass the X-Custd-Next-Cursor from the previous page.
     */
    exportContactsCSV(companySlug: string, after?: string, options?: RequestOptions): Promise<CampaignContactCSVExport>;
    /** Create a typed campaign contact field. */
    createContactField(companySlug: string, body: CampaignContactField, options?: RequestOptions): Promise<CampaignContactField>;
    /** List campaign contact fields. */
    listContactFields(companySlug: string, options?: RequestOptions): Promise<CampaignContactFieldList>;
    /** Read a campaign contact profile and its typed values. */
    getContactProfile(companySlug: string, profileID: string, options?: RequestOptions): Promise<CampaignContactProfileDetail>;
    /** Save typed filters for a campaign audience list. */
    createAudienceSegment(companySlug: string, body: CampaignAudienceSegmentDraft, options?: RequestOptions): Promise<CampaignAudienceSegment>;
    /** List saved campaign audience segments. */
    listAudienceSegments(companySlug: string, options?: RequestOptions): Promise<CampaignAudienceSegmentList>;
    /** Create a named campaign audience list. */
    createAudienceList(companySlug: string, body: CampaignAudienceListCreateRequest, options?: RequestOptions): Promise<CampaignAudienceList>;
    /** List named campaign audience lists. */
    listAudienceLists(companySlug: string, options?: RequestOptions): Promise<CampaignAudienceListResponse>;
    /** Read the company signup form state. */
    getSignupForm(companySlug: string, options?: RequestOptions): Promise<CampaignEmailSignupForm>;
    /** Enable or disable the company signup form. */
    setSignupForm(companySlug: string, enabled: boolean, options?: RequestOptions): Promise<CampaignEmailSignupForm>;
    /** Check campaign email addresses for syntax and DNS mail routes. */
    checkEmailAddresses(companySlug: string, body: CampaignEmailAddressCheckRequest, options?: RequestOptions): Promise<CampaignEmailAddressCheckResponse>;
    /** Create an email journey. */
    createJourney(companySlug: string, body: CampaignJourneyDraft, options?: RequestOptions): Promise<CampaignJourney>;
    /** List email journeys and how their contacts are doing. */
    listJourneys(companySlug: string, options?: RequestOptions): Promise<CampaignJourneyList>;
    /** Give an email journey a new version. */
    saveJourney(companySlug: string, journeyId: string, body: CampaignJourneyDraft, options?: RequestOptions): Promise<CampaignJourney>;
    /** Start or pause an email journey. */
    runJourney(companySlug: string, journeyId: string, body: CampaignJourneyRunRequest, options?: RequestOptions): Promise<CampaignJourney>;
    /** Send a newsletter to a list or segment. */
    scheduleNewsletter(companySlug: string, body: CampaignNewsletterRequest, options?: RequestOptions): Promise<CampaignNewsletter>;
    /** List the latest newsletters and how their emails are doing. */
    listNewsletters(companySlug: string, options?: RequestOptions): Promise<CampaignNewsletterList>;
    /** Cancel a newsletter. */
    cancelNewsletter(companySlug: string, newsletterId: string, options?: RequestOptions): Promise<CampaignNewsletter>;
    /** Create a campaign CRM sync connector. */
    createCRMConnector(companySlug: string, body: CampaignCRMConnectorRequest, options?: RequestOptions): Promise<CampaignCRMConnector>;
    /** List campaign CRM sync connectors. */
    listCRMConnectors(companySlug: string, options?: RequestOptions): Promise<CampaignCRMConnectorList>;
    /** Update a campaign CRM sync connector. */
    updateCRMConnector(companySlug: string, connectorId: string, body: CampaignCRMConnectorRequest, options?: RequestOptions): Promise<CampaignCRMConnector>;
    /** List CRM sync deliveries for a connector. */
    listCRMSyncDeliveries(companySlug: string, connectorId: string, query?: CampaignCRMSyncDeliveryListFilter, options?: RequestOptions): Promise<CampaignCRMSyncDeliveryList>;
    /** Revoke a campaign CRM sync connector. */
    revokeCRMConnector(companySlug: string, connectorId: string, options?: RequestOptions): Promise<CampaignCRMConnector>;
    /** Queue an idempotent CRM contact sync. */
    queueCRMSync(companySlug: string, connectorId: string, body: CampaignCRMSyncRequest, options?: RequestOptions): Promise<CampaignCRMSyncDelivery>;
    /** Create a campaign lead scoring rule. */
    createLeadScoreRule(companySlug: string, body: CampaignLeadScoreRuleRequest, options?: RequestOptions): Promise<CampaignLeadScoreRule>;
    /** List campaign lead scoring rules. */
    listLeadScoreRules(companySlug: string, options?: RequestOptions): Promise<CampaignLeadScoreRuleList>;
    /** Update a campaign lead scoring rule. */
    updateLeadScoreRule(companySlug: string, ruleId: string, body: CampaignLeadScoreRuleRequest, options?: RequestOptions): Promise<CampaignLeadScoreRule>;
    /** Delete a campaign lead scoring rule. */
    deleteLeadScoreRule(companySlug: string, ruleId: string, options?: RequestOptions): Promise<void>;
    /** List materialized contact lead scores. */
    listLeadScores(companySlug: string, query?: CampaignLeadScoreListFilter, options?: RequestOptions): Promise<CampaignLeadScoreList>;
    /** Read campaign email tracking and message archive settings. */
    getTrackingSettings(companySlug: string, options?: RequestOptions): Promise<CampaignTrackingSettings>;
    /** Update campaign email tracking and message archive settings. */
    updateTrackingSettings(companySlug: string, body: CampaignTrackingSettingsRequest, options?: RequestOptions): Promise<CampaignTrackingSettings>;
    /** Read campaign open and click tracking metrics. */
    getTrackingMetrics(companySlug: string, query?: CampaignTrackingMetricsFilter, options?: RequestOptions): Promise<CampaignTrackingSummary>;
    /** Register an inbound reply email domain. */
    createInboundEmailDomain(companySlug: string, body: CampaignInboundEmailDomainCreateRequest, options?: RequestOptions): Promise<CampaignInboundEmailDomain>;
    /** List registered inbound reply email domains. */
    listInboundEmailDomains(companySlug: string, options?: RequestOptions): Promise<CampaignInboundEmailDomainList>;
    /** Revoke an inbound reply email domain. */
    revokeInboundEmailDomain(companySlug: string, domainId: string, options?: RequestOptions): Promise<void>;
    /** Verify an inbound reply email domain through its company domain. */
    verifyInboundEmailDomain(companySlug: string, domainId: string, options?: RequestOptions): Promise<CampaignInboundEmailDomain>;
    /** Erase stored inbound email messages. */
    eraseInboundEmailMessages(companySlug: string, body: CampaignInboundEmailEraseRequest, options?: RequestOptions): Promise<CampaignInboundEmailEraseResponse>;
    /** List archived campaign email messages. */
    listMessageArchives(companySlug: string, query?: CampaignMessageArchiveFilter, options?: RequestOptions): Promise<CampaignMessageArchiveList>;
    /** Erase archived campaign email messages. */
    eraseMessageArchives(companySlug: string, body: CampaignMessageArchiveEraseRequest, options?: RequestOptions): Promise<CampaignMessageArchiveEraseResponse>;
    /** Read one archived campaign email message. */
    getMessageArchive(companySlug: string, deliveryUuid: string, options?: RequestOptions): Promise<CampaignMessageArchiveDetail>;
    /** Export archived campaign messages. */
    exportMessageArchives(companySlug: string, query?: CampaignMessageArchiveFilter, options?: RequestOptions): Promise<Uint8Array>;
}
