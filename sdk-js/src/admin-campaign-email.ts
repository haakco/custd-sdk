/**
 * Campaign email: published revisions and their rendering, scheduled runs, recipient permission, and
 * the welcome journey (welcome then reminder) driven by confirmed signups and activations.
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

export type CampaignWelcomeDefinition = {
  version: string;
  welcome: CampaignEmailSelection;
  reminder: CampaignEmailSelection;
};

/** Pauses the welcome journey when true and resumes it when false. */
export type CampaignWelcomePause = { paused: boolean };

export type CampaignWelcomeState = { version: string; paused: boolean };

export type CampaignWelcomeSignup = {
  contactId: string;
  email: string;
  confirmedAt: string;
  evidenceRef: string;
  evidenceSource: string;
};

export type CampaignWelcomeActivation = { contactId: string; activatedAt: string };

export type CampaignWelcomeEnrollment = {
  contactId: string;
  version?: string;
  welcomeRunId?: string;
  reminderRunId?: string;
  earliestReminderAt?: string;
  activatedAt?: string;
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

  putWelcomeDefinition(body: CampaignWelcomeDefinition, companySlug?: string): Promise<CampaignWelcomeState> {
    return this.request("PUT", scoped("/campaign-email-welcome/definition", companySlug), body);
  }

  setWelcomePaused(body: CampaignWelcomePause, companySlug?: string): Promise<CampaignWelcomeState> {
    return this.request("PUT", scoped("/campaign-email-welcome/pause", companySlug), body);
  }

  recordWelcomeConfirmedSignup(body: CampaignWelcomeSignup, companySlug?: string): Promise<CampaignWelcomeEnrollment> {
    return this.request("POST", scoped("/campaign-email-welcome/confirmed-signup", companySlug), body);
  }

  recordWelcomeActivation(body: CampaignWelcomeActivation, companySlug?: string): Promise<CampaignWelcomeEnrollment> {
    return this.request("POST", scoped("/campaign-email-welcome/activation", companySlug), body);
  }

  getWelcomeContact(contactId: string, companySlug?: string): Promise<CampaignWelcomeEnrollment> {
    return this.request(
      "GET",
      scoped(`/campaign-email-welcome/contacts/${encodeURIComponent(contactId)}`, companySlug),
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

function contactsPath(companySlug: string): string {
  return `/campaign-email/contacts/${encodeURIComponent(companySlug)}`;
}
