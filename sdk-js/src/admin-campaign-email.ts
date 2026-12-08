/**
 * Campaign email: published revisions and their rendering, scheduled runs, recipient permission, and
 * the email journeys that contacts follow.
 */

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
