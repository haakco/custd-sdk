/**
 * Campaign email: published revisions and their rendering, scheduled runs, recipient permission, and
 * the email journeys that contacts follow.
 */

import type { CompanyDomainRecord } from "./admin-company-domains.js";
import type { CampaignEmailSelection } from "./admin-email-relay.js";
import type { RequestOptions } from "./index.js";

type AdminRequester = <T>(method: string, path: string, body?: unknown, options?: RequestOptions) => Promise<T>;
type APIRequester = <T>(method: string, path: string, body?: unknown, options?: RequestOptions) => Promise<T>;

/** A published, immutable campaign revision. artifactJson is the campaign artifact as text. */
export type CampaignEmailRevision = { revision: string; artifactJson: string; publishedAt: string };

export type CampaignEmailRevisionPublishRequest = { revision: string; artifactJson: string };

export type CampaignEmailSignupForm = { enabled: boolean; url?: string };

export type CampaignAudienceList = {
  uuid: string;
  name: string;
  createdAt: string;
  signupUrl?: string;
};

export type CampaignAudienceListResponse = { lists: CampaignAudienceList[] };

export type CampaignAudienceListCreateRequest = { name: string };

export type CampaignContactField = {
  key: string;
  label: string;
  type: "text" | "integer" | "boolean" | "date";
};

export type CampaignContactFieldList = { fields: CampaignContactField[] };

export type CampaignContactValue = { key: string } & (
  | { text: string }
  | { integer: number }
  | { boolean: boolean }
  | { date: string }
);

export type CampaignAudienceSegmentDraft = {
  name: string;
  audienceListId: string;
  predicates: CampaignContactValue[];
};
export type CampaignAudienceSegment = CampaignAudienceSegmentDraft & { uuid: string };
export type CampaignAudienceSegmentList = { segments: CampaignAudienceSegment[] };

export type CampaignContactProfileUpdate = { email: string; values: CampaignContactValue[] };
export type CampaignContactProfile = { uuid: string; email: string };
export type CampaignContactProfileDetail = CampaignContactProfile & { values: CampaignContactValue[] };

export type CampaignContactCSVRefusal = { row: number; field?: string; reason: string };
export type CampaignContactCSVImport = { imported: number; refusals: CampaignContactCSVRefusal[] };
export type CampaignContactCSVExport = { content: Uint8Array; nextAfter: string };

export class CampaignContactCSVImportError extends Error {
  readonly name = "CampaignContactCSVImportError";

  constructor(readonly result: CampaignContactCSVImport) {
    super("custd: campaign contact CSV import refused");
  }
}

export type CampaignContactCSVRequester = (
  method: "GET" | "POST",
  path: string,
  body?: Uint8Array,
) => Promise<Response>;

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
export type SendingConnectionRequest = { from: string; token: string };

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

export type CampaignEmailRenderRequest = { slots: Record<string, string> };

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
  /** One to 25 addresses. Required unless `audienceSegmentId` supplies them. */
  recipients?: string[];
  scheduledAt: string;
  audienceDigest?: string;
  audienceListId?: string;
  /** A saved segment, which selects its own contacts: leave out the recipients, list and digest. */
  audienceSegmentId?: string;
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

export type CampaignEmailRecipient = { email: string };

export type CampaignEmailConfirmation = {
  email: string;
  confirmedAt: string;
  source: string;
  evidenceRef: string;
};

export type CampaignEmailPermission = { eligible: boolean; confirmedAt?: string; withdrawnAt?: string };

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
export type CampaignNewsletterList = { newsletters: CampaignNewsletter[] };

export type CampaignJourneyEntryKind = "signup" | "event" | "segment" | "score";

/** Which contacts start a journey. */
export type CampaignJourneyEntry = {
  kind: CampaignJourneyEntryKind;
  /** Omit for the default subscription or a segment. */
  audienceListId?: string;
  /** Set when kind is `event`. */
  event?: string;
  /** Set when kind is `segment`. */
  segmentId?: string;
  /** Minimum lead score that starts the journey, when kind is `score`. */
  minScore?: number;
};

export type CampaignJourneyStepKind =
  | "send"
  | "wait"
  | "condition"
  | "exit"
  | "notify_slack"
  | "notify_webhook"
  | "sync_crm";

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
  /** Meets a condition when the contact's lead score is at least this value. */
  minScore?: number;
  /** The later step to go to when a condition is not met. Omit to end the journey. */
  otherwise?: string;
  /** Title posted to Slack by a `notify_slack` step. */
  messageTitle?: string;
  /** Body posted to Slack by a `notify_slack` step. */
  messageBody?: string;
  /** Event name delivered to signed webhooks by a `notify_webhook` step. */
  webhookEvent?: string;
  /** CRM connector UUID targeted by a `sync_crm` step. */
  connectorId?: string;
};

export type CampaignJourneyDefinition = {
  entry: CampaignJourneyEntry;
  /** The event that ends the journey as a success. */
  goal?: string;
  steps: CampaignJourneyStep[];
};

export type CampaignJourneyDraft = { name: string; definition: CampaignJourneyDefinition };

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

export type CampaignJourneyList = { journeys: CampaignJourney[] };

/** Starts or resumes a journey when true and pauses it when false. */
export type CampaignJourneyRunRequest = { running: boolean };

/** Something a contact did in your application. id is your UUID for it. */
export type CampaignContactEvent = { id: string; email: string; name: string; occurredAt: string };

/** recorded is false when the event id was already reported. */
export type CampaignContactEventReceipt = { recorded: boolean };

export type CampaignEmailAddressCheckStatus = "valid" | "invalid" | "unknown";

export type CampaignEmailAddressCheckReason =
  | "mx_found"
  | "a_record_fallback"
  | "syntax"
  | "reserved_domain"
  | "null_mx"
  | "domain_not_found"
  | "no_mail_route"
  | "unroutable_mx"
  | "dns_lookup_unavailable";

export type CampaignEmailAddressCheckRequest = {
  addresses: string[];
};

export type CampaignEmailAddressCheckResult = {
  input: string;
  normalizedEmail?: string;
  status: CampaignEmailAddressCheckStatus;
  reason: CampaignEmailAddressCheckReason;
  isRole: boolean;
  checkedAt: string;
};

export type CampaignEmailAddressCheckResponse = {
  results: CampaignEmailAddressCheckResult[];
};

/**
 * A registered inbound reply domain. A proven company domain verifies it: `companyDomain` names the
 * one that covers it, or the one to prove, and while it is unverified `proofRecord` is that company
 * domain's one TXT record, which proves it and every name under it.
 */
export type CampaignInboundEmailDomain = {
  uuid: string;
  domain: string;
  companyDomain?: string;
  proofRecord?: CompanyDomainRecord;
  verifiedAt?: string;
  emitContactEvent: boolean;
  deliverWebhook: boolean;
  retentionDays: number;
  revokedAt?: string;
  createdAt: string;
  updatedAt: string;
};

export type CampaignInboundEmailDomainList = {
  domains: CampaignInboundEmailDomain[];
};

export type CampaignInboundEmailDomainCreateRequest = {
  domain: string;
  emitContactEvent?: boolean;
  deliverWebhook?: boolean;
  retentionDays?: number;
};

export type CampaignInboundEmailEraseRequest = {
  messageUuid?: string;
  email?: string;
};

export type CampaignInboundEmailEraseResponse = {
  deleted: number;
};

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

export type CampaignTrackingSettingsRequest = {
  trackingEnabled: boolean;
  openTrackingEnabled: boolean;
  clickTrackingEnabled: boolean;
  brandedBaseUrl: string;
  archiveEnabled: boolean;
  archiveRetentionDays: number;
};

export type CampaignTrackingMetricsFilter = {
  deliveryUuid?: string;
  runId?: string;
  journeyId?: string;
};

export type CampaignTrackingCounts = {
  humanOpens: number;
  automatedOpens: number;
  humanClicks: number;
  automatedClicks: number;
};

export type CampaignTrackingStepSummary = {
  stepId: string;
  emailVersion?: string;
  counts: CampaignTrackingCounts;
};

export type CampaignTrackingSummary = {
  deliveryUuid?: string;
  runId?: string;
  journeyId?: string;
  counts: CampaignTrackingCounts;
  byStep?: CampaignTrackingStepSummary[];
};

export type CampaignMessageArchiveFilter = {
  recipient?: string;
  deliveryUuid?: string;
};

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

export type CampaignMessageArchiveDetail = CampaignMessageArchiveItem & {
  html: string;
  text: string;
};

export type CampaignMessageArchiveList = {
  items: CampaignMessageArchiveItem[];
};

export type CampaignMessageArchiveEraseRequest = {
  recipientEmail?: string;
  deliveryUuid?: string;
};

export type CampaignMessageArchiveEraseResponse = {
  erasedCount: number;
};

export type CampaignLeadScoreTriggerKind = "event" | "field";

export type CampaignLeadScoreRule = {
  uuid: string;
  name: string;
  enabled: boolean;
  triggerKind: CampaignLeadScoreTriggerKind;
  eventName?: string;
  fieldKey?: string;
  fieldType?: CampaignContactField["type"];
  textValue?: string;
  integerValue?: number;
  booleanValue?: boolean;
  dateValue?: string;
  points: number;
  maxPerContact?: number;
  createdAt: string;
  updatedAt: string;
};

export type CampaignLeadScoreRuleRequest = {
  name: string;
  enabled?: boolean;
  triggerKind: CampaignLeadScoreTriggerKind;
  eventName?: string;
  fieldKey?: string;
  fieldType?: CampaignContactField["type"];
  textValue?: string;
  integerValue?: number;
  booleanValue?: boolean;
  dateValue?: string;
  points: number;
  maxPerContact?: number;
};

export type CampaignLeadScoreRuleList = {
  rules: CampaignLeadScoreRule[];
};

export type CampaignLeadScoreListFilter = {
  email?: string;
  limit?: number;
};

export type CampaignContactLeadScore = {
  email: string;
  score: number;
  updatedAt: string;
};

export type CampaignLeadScoreList = {
  scores: CampaignContactLeadScore[];
};

export type CampaignCRMSyncDeliveryState = "pending" | "sent" | "failed" | "revoked";

export type CampaignCRMConnector = {
  uuid: string;
  name: string;
  endpointUrl: string;
  authHeaderName: string;
  hasCredential: boolean;
  fieldMapping: Record<string, string>;
  enabled: boolean;
  revokedAt?: string;
  createdAt: string;
  updatedAt: string;
};

export type CampaignCRMConnectorList = {
  connectors: CampaignCRMConnector[];
};

export type CampaignCRMConnectorRequest = {
  name: string;
  endpointUrl: string;
  authHeaderName?: string;
  credential?: string;
  clearCredential?: boolean;
  fieldMapping?: Record<string, string>;
  enabled?: boolean;
};

export type CampaignCRMSyncRequest = {
  email: string;
  idempotencyKey?: string;
};

export type CampaignCRMSyncDelivery = {
  uuid: string;
  connectorId: string;
  idempotencyKey: string;
  email: string;
  journeyId?: string;
  stepId?: string;
  payloadHash: string;
  state: CampaignCRMSyncDeliveryState;
  attemptCount: number;
  lastStatus?: number;
  lastErrorClass?: string;
  createdAt: string;
  updatedAt: string;
};

export type CampaignCRMSyncDeliveryListFilter = {
  limit?: number;
};

export type CampaignCRMSyncDeliveryList = {
  deliveries: CampaignCRMSyncDelivery[];
};

type WireRunStatus = Omit<CampaignEmailRunStatus, "deliveries"> & {
  deliveries: CampaignEmailRunRecipientStatus[] | null;
};

export class CampaignEmailAdminClient {
  constructor(
    private readonly request: AdminRequester,
    private readonly apiRequest: APIRequester,
    private readonly csvRequest?: CampaignContactCSVRequester,
  ) {}

  getSignupForm(companySlug: string): Promise<CampaignEmailSignupForm> {
    return this.apiRequest("GET", signupFormPath(companySlug));
  }

  setSignupForm(companySlug: string, enabled: boolean): Promise<CampaignEmailSignupForm> {
    return this.apiRequest("PUT", signupFormPath(companySlug), { enabled });
  }

  listAudienceLists(companySlug: string): Promise<CampaignAudienceListResponse> {
    return this.apiRequest("GET", audienceListsPath(companySlug));
  }

  createAudienceList(companySlug: string, body: CampaignAudienceListCreateRequest): Promise<CampaignAudienceList> {
    return this.apiRequest("POST", audienceListsPath(companySlug), body);
  }

  listAudienceSegments(companySlug: string): Promise<CampaignAudienceSegmentList> {
    return this.apiRequest("GET", `${contactsPath(companySlug)}/segments`);
  }

  createAudienceSegment(companySlug: string, body: CampaignAudienceSegmentDraft): Promise<CampaignAudienceSegment> {
    return this.apiRequest("POST", `${contactsPath(companySlug)}/segments`, body);
  }

  listContactFields(companySlug: string): Promise<CampaignContactFieldList> {
    return this.apiRequest("GET", `${contactsPath(companySlug)}/fields`);
  }

  createContactField(companySlug: string, body: CampaignContactField): Promise<CampaignContactField> {
    return this.apiRequest("POST", `${contactsPath(companySlug)}/fields`, body);
  }

  upsertContactProfile(companySlug: string, body: CampaignContactProfileUpdate): Promise<CampaignContactProfile> {
    return this.apiRequest("PUT", contactsPath(companySlug), body);
  }

  getContactProfile(companySlug: string, profileId: string): Promise<CampaignContactProfileDetail> {
    return this.apiRequest("GET", `${contactsPath(companySlug)}/profiles/${encodeURIComponent(profileId)}`);
  }

  async importContactsCSV(companySlug: string, content: Uint8Array): Promise<CampaignContactCSVImport> {
    const response = await this.requestCSV("POST", `${contactsPath(companySlug)}/import`, content);
    const payload = (await response.json()) as CampaignContactCSVImport;
    const result = { ...payload, refusals: payload.refusals ?? [] };
    if (response.status === 422) throw new CampaignContactCSVImportError(result);
    return result;
  }

  async exportContactsCSV(companySlug: string, after = ""): Promise<CampaignContactCSVExport> {
    const suffix = after === "" ? "" : `?after=${encodeURIComponent(after)}`;
    const response = await this.requestCSV("GET", `${contactsPath(companySlug)}/export${suffix}`);
    return {
      content: new Uint8Array(await response.arrayBuffer()),
      nextAfter: response.headers.get("x-custd-next-cursor") ?? "",
    };
  }

  private requestCSV(method: "GET" | "POST", path: string, body?: Uint8Array): Promise<Response> {
    if (!this.csvRequest) throw new Error("custd: campaign contact CSV requires the CustdClient transport");
    return this.csvRequest(method, path, body);
  }

  createRevision(body: CampaignEmailRevisionPublishRequest, companySlug?: string): Promise<CampaignEmailRevision> {
    return this.request("POST", scoped("/campaign-email-revisions", companySlug), body);
  }

  getRevision(revision: string, companySlug?: string): Promise<CampaignEmailRevision> {
    return this.request("GET", scoped(revisionPath(revision), companySlug));
  }

  renderRevision(revision: string, body: CampaignEmailRenderRequest): Promise<CampaignEmailRenderResult> {
    return this.request("POST", `${revisionPath(revision)}/render`, body);
  }

  previewRevision(
    revision: string,
    body: CampaignEmailRenderRequest,
    companySlug?: string,
  ): Promise<CampaignEmailRenderResult> {
    return this.request("POST", scoped(`${revisionPath(revision)}/preview`, companySlug), body);
  }

  startRun(body: CampaignEmailRunScheduleRequest, companySlug?: string): Promise<CampaignEmailRunStatus> {
    return this.run("POST", "/campaign-email-runs", companySlug, body);
  }

  getRun(runId: string, companySlug?: string): Promise<CampaignEmailRunStatus> {
    return this.run("GET", runPath(runId), companySlug);
  }

  cancelRun(runId: string, companySlug?: string): Promise<CampaignEmailRunStatus> {
    return this.run("POST", `${runPath(runId)}/cancel`, companySlug);
  }

  checkPermission(body: CampaignEmailRecipient, companySlug?: string): Promise<CampaignEmailPermission> {
    return this.request("POST", scoped("/campaign-email-permissions/check", companySlug), body);
  }

  confirmPermission(body: CampaignEmailConfirmation, companySlug?: string): Promise<CampaignEmailPermission> {
    return this.request("POST", scoped("/campaign-email-permissions/confirm", companySlug), body);
  }

  withdrawPermission(body: CampaignEmailRecipient, companySlug?: string): Promise<CampaignEmailPermission> {
    return this.request("POST", scoped("/campaign-email-permissions/withdraw", companySlug), body);
  }

  listNewsletters(companySlug: string): Promise<CampaignNewsletterList> {
    return this.apiRequest("GET", newslettersPath(companySlug));
  }

  /** Sends a newsletter to the confirmed subscribers of a list or segment. */
  scheduleNewsletter(companySlug: string, body: CampaignNewsletterRequest): Promise<CampaignNewsletter> {
    return this.apiRequest("POST", newslettersPath(companySlug), body);
  }

  /** Stops the emails that have not been handed over yet. */
  cancelNewsletter(companySlug: string, newsletterId: string): Promise<CampaignNewsletter> {
    return this.apiRequest("POST", `${newslettersPath(companySlug)}/${encodeURIComponent(newsletterId)}/cancel`);
  }

  listJourneys(companySlug: string): Promise<CampaignJourneyList> {
    return this.apiRequest("GET", journeysPath(companySlug));
  }

  /** Adds a journey. It stays stopped until runJourney starts it. */
  createJourney(companySlug: string, body: CampaignJourneyDraft): Promise<CampaignJourney> {
    return this.apiRequest("POST", journeysPath(companySlug), body);
  }

  /** Gives a journey a new version. */
  saveJourney(companySlug: string, journeyId: string, body: CampaignJourneyDraft): Promise<CampaignJourney> {
    return this.apiRequest("PUT", `${journeysPath(companySlug)}/${encodeURIComponent(journeyId)}`, body);
  }

  /** Starts, resumes or pauses a journey. */
  runJourney(companySlug: string, journeyId: string, body: CampaignJourneyRunRequest): Promise<CampaignJourney> {
    return this.apiRequest("PUT", `${journeysPath(companySlug)}/${encodeURIComponent(journeyId)}/running`, body);
  }

  /**
   * Reports what a contact did in your application. A client using a machine credential with
   * events.write can call it, and repeating an event id is safe.
   */
  recordContactEvent(companySlug: string, body: CampaignContactEvent): Promise<CampaignContactEventReceipt> {
    return this.apiRequest("POST", `${contactsPath(companySlug)}/events`, body);
  }

  checkEmailAddresses(
    companySlug: string,
    body: CampaignEmailAddressCheckRequest,
  ): Promise<CampaignEmailAddressCheckResponse> {
    return this.apiRequest("POST", addressChecksPath(companySlug), body);
  }

  listInboundEmailDomains(companySlug: string): Promise<CampaignInboundEmailDomainList> {
    return this.apiRequest("GET", inboundDomainsPath(companySlug));
  }

  createInboundEmailDomain(
    companySlug: string,
    body: CampaignInboundEmailDomainCreateRequest,
  ): Promise<CampaignInboundEmailDomain> {
    return this.apiRequest("POST", inboundDomainsPath(companySlug), body);
  }

  /**
   * Verifies the domain once a proven company domain covers it. Until then it returns the domain
   * unverified (no `verifiedAt`) with the company domain's `proofRecord` to publish; that is not an
   * error. A verified domain is never checked again.
   */
  verifyInboundEmailDomain(companySlug: string, domainId: string): Promise<CampaignInboundEmailDomain> {
    return this.apiRequest("POST", `${inboundDomainsPath(companySlug)}/${encodeURIComponent(domainId)}/verify`);
  }

  revokeInboundEmailDomain(companySlug: string, domainId: string): Promise<void> {
    return this.apiRequest("DELETE", `${inboundDomainsPath(companySlug)}/${encodeURIComponent(domainId)}`);
  }

  eraseInboundEmailMessages(
    companySlug: string,
    body: CampaignInboundEmailEraseRequest,
  ): Promise<CampaignInboundEmailEraseResponse> {
    return this.apiRequest("POST", `${inboundMessagesPath(companySlug)}/erase`, body);
  }

  getTrackingSettings(companySlug: string): Promise<CampaignTrackingSettings> {
    return this.apiRequest("GET", trackingSettingsPath(companySlug));
  }

  updateTrackingSettings(
    companySlug: string,
    body: CampaignTrackingSettingsRequest,
  ): Promise<CampaignTrackingSettings> {
    return this.apiRequest("PUT", trackingSettingsPath(companySlug), body);
  }

  getTrackingMetrics(companySlug: string, filter?: CampaignTrackingMetricsFilter): Promise<CampaignTrackingSummary> {
    const params = new URLSearchParams();
    if (filter?.deliveryUuid) params.set("deliveryUuid", filter.deliveryUuid);
    if (filter?.runId) params.set("runId", filter.runId);
    if (filter?.journeyId) params.set("journeyId", filter.journeyId);
    return this.apiRequest("GET", withQuery(trackingMetricsPath(companySlug), params));
  }

  listMessageArchives(companySlug: string, filter?: CampaignMessageArchiveFilter): Promise<CampaignMessageArchiveList> {
    const params = new URLSearchParams();
    if (filter?.recipient) params.set("recipient", filter.recipient);
    if (filter?.deliveryUuid) params.set("deliveryUuid", filter.deliveryUuid);
    return this.apiRequest("GET", withQuery(archivesPath(companySlug), params));
  }

  getMessageArchive(companySlug: string, deliveryUuid: string): Promise<CampaignMessageArchiveDetail> {
    return this.apiRequest("GET", `${archivesPath(companySlug)}/${encodeURIComponent(deliveryUuid)}`);
  }

  eraseMessageArchives(
    companySlug: string,
    body: CampaignMessageArchiveEraseRequest,
  ): Promise<CampaignMessageArchiveEraseResponse> {
    return this.apiRequest("POST", `${archivesPath(companySlug)}/erase`, body);
  }

  listLeadScoreRules(companySlug: string): Promise<CampaignLeadScoreRuleList> {
    return this.apiRequest("GET", leadScoreRulesPath(companySlug));
  }

  createLeadScoreRule(companySlug: string, body: CampaignLeadScoreRuleRequest): Promise<CampaignLeadScoreRule> {
    return this.apiRequest("POST", leadScoreRulesPath(companySlug), body);
  }

  updateLeadScoreRule(
    companySlug: string,
    ruleId: string,
    body: CampaignLeadScoreRuleRequest,
  ): Promise<CampaignLeadScoreRule> {
    return this.apiRequest("PUT", `${leadScoreRulesPath(companySlug)}/${encodeURIComponent(ruleId)}`, body);
  }

  deleteLeadScoreRule(companySlug: string, ruleId: string): Promise<void> {
    return this.apiRequest("DELETE", `${leadScoreRulesPath(companySlug)}/${encodeURIComponent(ruleId)}`);
  }

  listLeadScores(companySlug: string, filter?: CampaignLeadScoreListFilter): Promise<CampaignLeadScoreList> {
    const params = new URLSearchParams();
    if (filter?.email) params.set("email", filter.email);
    if (filter?.limit !== undefined) params.set("limit", String(filter.limit));
    return this.apiRequest("GET", withQuery(leadScoresPath(companySlug), params));
  }

  listCRMConnectors(companySlug: string): Promise<CampaignCRMConnectorList> {
    return this.apiRequest("GET", crmConnectorsPath(companySlug));
  }

  createCRMConnector(companySlug: string, body: CampaignCRMConnectorRequest): Promise<CampaignCRMConnector> {
    return this.apiRequest("POST", crmConnectorsPath(companySlug), body);
  }

  updateCRMConnector(
    companySlug: string,
    connectorId: string,
    body: CampaignCRMConnectorRequest,
  ): Promise<CampaignCRMConnector> {
    return this.apiRequest("PUT", `${crmConnectorsPath(companySlug)}/${encodeURIComponent(connectorId)}`, body);
  }

  revokeCRMConnector(companySlug: string, connectorId: string): Promise<CampaignCRMConnector> {
    return this.apiRequest("POST", `${crmConnectorsPath(companySlug)}/${encodeURIComponent(connectorId)}/revoke`);
  }

  queueCRMSync(
    companySlug: string,
    connectorId: string,
    body: CampaignCRMSyncRequest,
  ): Promise<CampaignCRMSyncDelivery> {
    return this.apiRequest("POST", `${crmConnectorsPath(companySlug)}/${encodeURIComponent(connectorId)}/sync`, body);
  }

  listCRMSyncDeliveries(
    companySlug: string,
    connectorId: string,
    filter?: CampaignCRMSyncDeliveryListFilter,
  ): Promise<CampaignCRMSyncDeliveryList> {
    const params = new URLSearchParams();
    if (filter?.limit !== undefined) params.set("limit", String(filter.limit));
    return this.apiRequest(
      "GET",
      withQuery(`${crmConnectorsPath(companySlug)}/${encodeURIComponent(connectorId)}/deliveries`, params),
    );
  }

  private async run(
    method: string,
    path: string,
    companySlug: string | undefined,
    body?: CampaignEmailRunScheduleRequest,
  ): Promise<CampaignEmailRunStatus> {
    const status = await this.request<WireRunStatus>(method, scoped(path, companySlug), body);
    return { ...status, deliveries: status.deliveries ?? [] };
  }
}

function revisionPath(revision: string): string {
  return `/campaign-email-revisions/${encodeURIComponent(revision)}`;
}

function runPath(runId: string): string {
  return `/campaign-email-runs/${encodeURIComponent(runId)}`;
}

function signupFormPath(companySlug: string): string {
  return `/campaign-email/signup-forms/${encodeURIComponent(companySlug)}`;
}

function audienceListsPath(companySlug: string): string {
  return `/campaign-email/audience-lists/${encodeURIComponent(companySlug)}`;
}

function scoped(path: string, companySlug?: string): string {
  return companySlug ? `${path}?companySlug=${encodeURIComponent(companySlug)}` : path;
}

function newslettersPath(companySlug: string): string {
  return `/campaign-email/newsletters/${encodeURIComponent(companySlug)}`;
}

function journeysPath(companySlug: string): string {
  return `/campaign-email/journeys/${encodeURIComponent(companySlug)}`;
}

function contactsPath(companySlug: string): string {
  return `/campaign-email/contacts/${encodeURIComponent(companySlug)}`;
}

function addressChecksPath(companySlug: string): string {
  return `/campaign-email/address-checks/${encodeURIComponent(companySlug)}`;
}

function inboundDomainsPath(companySlug: string): string {
  return `/campaign-email/inbound-domains/${encodeURIComponent(companySlug)}`;
}

function inboundMessagesPath(companySlug: string): string {
  return `/campaign-email/inbound-messages/${encodeURIComponent(companySlug)}`;
}

function trackingSettingsPath(companySlug: string): string {
  return `/campaign-email/tracking-settings/${encodeURIComponent(companySlug)}`;
}

function trackingMetricsPath(companySlug: string): string {
  return `/campaign-email/tracking-metrics/${encodeURIComponent(companySlug)}`;
}

function archivesPath(companySlug: string): string {
  return `/campaign-email/archives/${encodeURIComponent(companySlug)}`;
}

function leadScoreRulesPath(companySlug: string): string {
  return `/campaign-email/lead-scoring/rules/${encodeURIComponent(companySlug)}`;
}

function leadScoresPath(companySlug: string): string {
  return `/campaign-email/lead-scoring/scores/${encodeURIComponent(companySlug)}`;
}

function crmConnectorsPath(companySlug: string): string {
  return `/campaign-email/crm-connectors/${encodeURIComponent(companySlug)}`;
}

function withQuery(path: string, params: URLSearchParams): string {
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}
