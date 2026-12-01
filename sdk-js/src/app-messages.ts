import type { RequestOptions } from "./index.js";
import { emptyAppNullLists } from "./response-lists.js";
import {
  requireBoolean,
  requireInteger,
  requireObjectList,
  requireRecord,
  requireString,
} from "./response-validation.js";

export type AppMessageSource = "sms" | "imessage" | "whatsapp";

export interface AppMessageSession {
  companySlug: string;
  principalId: string;
  importAllowed: boolean;
  whatsappSourceGeneration?: number;
}

export type AppMessageConnectorState = "active" | "paused" | "stale" | "disconnected";
export type AppMessageConnectorConnection = "connecting" | "importing_history" | "syncing" | "offline" | "pair_again";

export interface AppMessageConnectorControl {
  action: "pause" | "resume" | "disconnect";
}

export interface AppMessageConnectorReport {
  connectionState: AppMessageConnectorConnection;
  pendingMedia: number;
}

export interface AppMessageConnectorStatus {
  state: AppMessageConnectorState;
  grantId?: string;
  sourceGeneration?: number;
  createdAt?: string;
  updatedAt?: string;
  lastReportAt?: string;
  pendingMedia?: number;
  connectionState?: AppMessageConnectorConnection;
}

export interface AppMessageConnectorEnrollment {
  status: AppMessageConnectorStatus;
  bearerToken: string;
}

/**
 * One edit or revoke. A revoke may name the message's provider identity (`providerMessageId`
 * and `chatAddress`, plus `authorAddress` in a group), so it suppresses a later sighting from
 * any source even before Custd has seen the message.
 */
export interface AppMessageMutation {
  externalId: string;
  operationId: string;
  kind: "edit" | "revoke";
  revision: number;
  text?: string;
  providerMessageId?: string;
  chatAddress?: string;
  authorAddress?: string;
}

export interface AppMessageMutationBatch {
  source: "whatsapp";
  mutations: AppMessageMutation[];
  sourceGeneration: number;
}

export interface AppMessageMutationResult {
  externalId: string;
  operationId: string;
  status: string;
  errorCode?: string;
}

export interface AppMessageMutationBatchResponse {
  results: AppMessageMutationResult[];
}

export interface AppMessageInput {
  externalId: string;
  threadId: string | null;
  sender: string | null;
  participants: string[];
  timestamp: string;
  direction: string;
  text: string;
}

export interface AppMessageBatchRequest {
  source: AppMessageSource;
  messages: AppMessageInput[];
  sourceGeneration?: number;
}

export interface AppMessageImportResult {
  externalId: string;
  status: string;
  messageUuid?: string;
  errorCode?: string;
}

export interface AppMessageBatchResponse {
  results: AppMessageImportResult[];
}

/** Keeps messages with at least one current attachment of this kind. */
export type AppMessageAttachmentFilter = "any" | "image" | "pdf" | "photo" | "screenshot" | "document";

export interface AppMessageSearchRequest {
  /** Up to 512 characters: words, a quoted phrase or a whole number. Blank browses. */
  query?: string;
  source?: AppMessageSource;
  from?: string;
  to?: string;
  limit?: number;
  cursor?: string;
  attachment?: AppMessageAttachmentFilter;
  /** Only messages this person wrote, under any of their linked addresses. */
  personUuid?: string;
  /** Only messages in this merged conversation, from the chats lookup. */
  conversationUuid?: string;
}

export type AppMessageThumbnailStatus = "pending" | "ready" | "failed" | "not_applicable";

/** Thumbnail state of one attachment. When ready, fetch it with downloadThumbnail; the size reserves layout. */
export interface AppMessageMediaThumbnail {
  status: AppMessageThumbnailStatus;
  contentType?: string;
  width?: number;
  height?: number;
}

export interface AppMessageMediaMetadata {
  mediaUuid: string;
  contentType: string;
  byteCount: number;
  ocrStatus: string;
  ocrText?: string;
  imageKind?: string;
  ocrDecision?: string;
  textLikelihood?: string;
  thumbnail: AppMessageMediaThumbnail;
}

/** One attachment page that matched an archive search. */
export interface AppMessageAttachmentPageMatch {
  mediaUuid: string;
  pageNumber: number;
}

/** Who wrote a placed message. displayName is "You" for the owner. */
export interface AppMessageAuthor {
  actorUuid: string;
  personUuid?: string;
  displayName: string;
  self: boolean;
}

/** The merged chat a placed message belongs to, whichever address it was seen under. */
export interface AppMessageConversation {
  conversationUuid: string;
  displayName: string;
}

export interface AppMessage {
  messageUuid: string;
  source: string;
  externalId: string;
  threadId: string;
  sender: string;
  participants: string[];
  timestamp: string;
  direction: string;
  text: string;
  media?: AppMessageMediaMetadata[];
  attachmentPageMatches?: AppMessageAttachmentPageMatch[];
  /** Absent until the archive places the message. */
  author?: AppMessageAuthor;
  /** Absent until the archive places the message. */
  conversation?: AppMessageConversation;
}

export interface AppMessageSearchResponse {
  messages: AppMessage[];
  nextCursor?: string;
}

export interface AppMessageReadResponse {
  message: AppMessage;
}

/**
 * Asks for the conversation around one message. Without a cursor it returns the message and up to
 * limit (1-100, default 20) messages on each side; before or after loads the next page on that side only.
 */
export interface AppMessageContextRequest {
  messageUuid: string;
  limit?: number;
  before?: string;
  after?: string;
}

export interface AppMessageContextResponse {
  anchorMessageUuid: string;
  /** Messages oldest first. */
  messages: AppMessage[];
  /** Pass as before to load older messages. */
  beforeCursor?: string;
  /** Pass as after to load newer messages. */
  afterCursor?: string;
}

export interface AppMessageDeleteSourceResponse {
  source: string;
  deletedCount: number;
  sourceGeneration?: number;
}

export interface AppMessageMediaUpload {
  messageUuid: string;
  image: Uint8Array;
  sourceGeneration?: number;
}

export interface AppMessageMediaRef {
  messageUuid: string;
  mediaUuid: string;
}

export interface AppMessageMedia {
  /** Originals may be PDF; thumbnails are always JPEG or PNG. */
  contentType: "image/jpeg" | "image/png" | "application/pdf";
  image: Uint8Array;
}

/** Lists the owner's people for the person filter. A blank query lists everyone. */
export interface AppMessagePeopleRequest {
  query?: string;
  /** 1-50, default 20. */
  limit?: number;
}

export interface AppMessagePerson {
  personUuid: string;
  displayName: string;
}

export interface AppMessagePeopleResponse {
  /** Names starting with the query first, then by name. */
  people: AppMessagePerson[];
}

/** Lists the owner's conversations for the conversation filter. A blank query lists all. */
export interface AppMessageChatsRequest {
  query?: string;
  /** 1-50, default 20. */
  limit?: number;
}

export type AppMessageChatKind = "direct" | "group";

export interface AppMessageChat {
  conversationUuid: string;
  displayName: string;
  kind: AppMessageChatKind;
}

export interface AppMessageChatsResponse {
  /** Names starting with the query first, then the most recently active. */
  chats: AppMessageChat[];
}

export interface AppMessageObservationInput {
  observationSource: "native" | "wacli" | "export" | "apple_reader";
  recordKey: string;
  /** Earlier record key of the same capture, for re-keying. */
  previousRecordKey?: string;
  chatAddress: string;
  /** Required for incoming messages. */
  authorAddress?: string;
  direction: "incoming" | "outgoing";
  /** Absent for export lines. */
  providerMessageId?: string;
  timestamp: string;
  text: string;
}

/** Sightings of messages from one source. The connector and native records must name the source generation. */
export interface AppMessageObservationBatch {
  source: AppMessageSource;
  sourceGeneration?: number;
  observations: AppMessageObservationInput[];
}

export interface AppMessageObservationResult {
  recordKey: string;
  /** created, merged, already_observed, conflict, suppressed or invalid. */
  outcome: string;
  messageUuid?: string;
  errorCode?: string;
}

export interface AppMessageObservationBatchResponse {
  results: AppMessageObservationResult[];
}

export interface AppMessageContactInput {
  address: string;
  nameKind: "address_book" | "saved_contact" | "business" | "push";
  name: string;
  observedAt: string;
}

export interface AppMessageChatNameInput {
  chatAddress: string;
  name: string;
  observedAt: string;
}

/** Names seen on one source for correspondents and group chats. The connector must name the source generation. */
export interface AppMessageContactBatch {
  source: AppMessageSource;
  sourceGeneration?: number;
  contacts: AppMessageContactInput[];
  chatNames: AppMessageChatNameInput[];
}

export interface AppMessageContactBatchResponse {
  recordedNames: number;
  linkedPeople: number;
}

/** The owner's contact cards, up to 500. Each card becomes one person who owns its phones and emails across every source. */
export interface AppMessageAddressBookRequest {
  cards: AppMessageAddressBookCard[];
}

export interface AppMessageAddressBookCard {
  displayName: string;
  /** International format: + and digits, for example +27821234567. */
  phones?: string[];
  emails?: string[];
}

/** A card touching a person the owner confirmed is counted in `conflicts` and changes nothing. */
export interface AppMessageAddressBookResponse {
  created: number;
  updated: number;
  merged: number;
  conflicts: number;
  linkedSenders: number;
}

/** Pairs of addresses on one source account that name the same correspondent or chat; up to 500. */
export interface AppMessageAliasBatch {
  source: AppMessageSource;
  sourceGeneration?: number;
  aliases: AppMessageAlias[];
}

export interface AppMessageAlias {
  address: string;
  alias: string;
}

/** One result per pair, in request order. An invalid pair changed nothing and did not block the others. */
export interface AppMessageAliasResult {
  address: string;
  alias: string;
  status: "linked" | "invalid";
  mergedMessages: number;
  errorCode?: string;
}

export interface AppMessageAliasBatchResponse {
  results: AppMessageAliasResult[];
}

export interface AppMessageSourceCoverage {
  /** native, wacli, export or apple_reader. */
  source: string;
  messages: number;
  observations: number;
}

export interface AppMessageCoverageSummary {
  chats: number;
  chatsBehindBestSource: number;
  messages: number;
  unplacedMessages: number;
  oldestMessageAt?: string;
  newestMessageAt?: string;
  openConflicts: number;
}

export interface AppMessageAttachmentExtraction {
  pending: number;
  ready: number;
  partial: number;
  failed: number;
  skipped: number;
}

export interface AppMessageThumbnailCoverage {
  notRequested: number;
  pending: number;
  ready: number;
  failed: number;
}

export interface AppMessageAttachmentCoverage {
  stored: number;
  uploading: number;
  extraction: AppMessageAttachmentExtraction;
  thumbnails: AppMessageThumbnailCoverage;
}

export interface AppMessageConflictCoverage {
  /** timestamp_mismatch, direction_mismatch, ambiguous_export_match or unplaced. */
  kind: string;
  open: number;
}

export interface AppMessageChatSources {
  primarySource: string;
  bestSource: string;
  behindBestSource: number;
  observed: AppMessageSourceCoverage[];
}

export interface AppMessageChatCoverage {
  chatUuid: string;
  source: string;
  kind: string;
  name?: string;
  messages: number;
  oldestMessageAt: string;
  newestMessageAt: string;
  attachmentsStored: number;
  openConflicts: number;
  sources: AppMessageChatSources;
}

/** What the archive holds, what is missing and what is still recovering. */
export interface AppMessageCoverageReport {
  /** complete, partial, stale or unavailable. */
  status: string;
  /** Why the status is not complete; empty when complete. */
  reasons: string[];
  generatedAt: string;
  summary: AppMessageCoverageSummary;
  sources: AppMessageSourceCoverage[];
  attachments: AppMessageAttachmentCoverage;
  conflicts: AppMessageConflictCoverage[];
  connector: AppMessageConnectorStatus;
  /** Chats behind their best source first, then newest first. */
  chats: AppMessageChatCoverage[];
}

type Request = (
  method: string,
  path: string,
  body?: unknown,
  options?: RequestOptions,
  headers?: Record<string, string>,
) => Promise<unknown>;
type Download = (path: string, options?: RequestOptions) => Promise<Response>;

const root = "/app/messages";
const context = "message archive response";
const maxMediaBytes = 10 * 1024 * 1024;
const thumbnailTypes = ["image/jpeg", "image/png"] as const;
const originalTypes = [...thumbnailTypes, "application/pdf"] as const;

function messagePath(messageUuid: string): string {
  return `${root}/${encodeURIComponent(messageUuid)}`;
}

export class AppMessageClient {
  constructor(
    private readonly request: Request,
    private readonly download: Download,
  ) {}

  async session(options?: RequestOptions): Promise<AppMessageSession> {
    const data = requireRecord(await this.request("GET", `${root}/session`, undefined, options), context);
    requireString(data, "companySlug", context);
    requireString(data, "principalId", context);
    requireBoolean(data, "importAllowed", context);
    return data as unknown as AppMessageSession;
  }

  /** Read the signed-in archive owner's current connector status. */
  async getConnector(options?: RequestOptions): Promise<AppMessageConnectorStatus> {
    return connectorStatus(await this.request("GET", `${root}/connector`, undefined, options));
  }

  /** Use a human tenant administrator token. The connector bearer is returned once. */
  async enrollConnector(options?: RequestOptions): Promise<AppMessageConnectorEnrollment> {
    const data = requireRecord(await this.request("POST", `${root}/connector/enroll`, undefined, options), context);
    return { status: connectorStatus(data.status), bearerToken: requireString(data, "bearerToken", context) };
  }

  async controlConnector(
    request: AppMessageConnectorControl,
    options?: RequestOptions,
  ): Promise<AppMessageConnectorStatus> {
    return connectorStatus(await this.request("POST", `${root}/connector/control`, request, options));
  }

  /** Verify a connector bearer and read its bound archive generation. */
  async connectorSession(options?: RequestOptions): Promise<AppMessageSession> {
    const data = requireRecord(await this.request("GET", `${root}/connector/session`, undefined, options), context);
    requireString(data, "companySlug", context);
    requireString(data, "principalId", context);
    requireBoolean(data, "importAllowed", context);
    requireInteger(data, "whatsappSourceGeneration", context);
    return data as unknown as AppMessageSession;
  }

  /** Use the connector bearer to report connection state and pending media. */
  async reportConnector(
    request: AppMessageConnectorReport,
    options?: RequestOptions,
  ): Promise<AppMessageConnectorStatus> {
    return connectorStatus(await this.request("POST", `${root}/connector/report`, request, options));
  }

  /** Apply native message edits or revocations with the connector bearer. */
  async mutate(request: AppMessageMutationBatch, options?: RequestOptions): Promise<AppMessageMutationBatchResponse> {
    const data = requireRecord(await this.request("POST", `${root}/mutations`, request, options), context);
    requireObjectList(data, "results", context);
    return data as unknown as AppMessageMutationBatchResponse;
  }

  async import(request: AppMessageBatchRequest, options?: RequestOptions): Promise<AppMessageBatchResponse> {
    const data = requireRecord(await this.request("POST", `${root}/batch`, request, options), context);
    requireObjectList(data, "results", context);
    return data as unknown as AppMessageBatchResponse;
  }

  async search(request: AppMessageSearchRequest, options?: RequestOptions): Promise<AppMessageSearchResponse> {
    const path = `${root}/search`;
    const response = await this.request("POST", path, request, options);
    const data = requireRecord(emptyAppNullLists("POST", `/api/v1${path}`, response), context);
    requireObjectList(data, "messages", context);
    return data as unknown as AppMessageSearchResponse;
  }

  async get(messageUuid: string, options?: RequestOptions): Promise<AppMessageReadResponse> {
    const path = messagePath(messageUuid);
    const response = await this.request("GET", path, undefined, options);
    const data = requireRecord(emptyAppNullLists("GET", `/api/v1${path}`, response), context);
    requireRecord(data.message, context);
    return data as unknown as AppMessageReadResponse;
  }

  /** Read the conversation around one archived message, oldest first. */
  async context(request: AppMessageContextRequest, options?: RequestOptions): Promise<AppMessageContextResponse> {
    if (request.before && request.after) {
      throw new Error("custd: archive context takes before or after, not both");
    }
    if (request.limit !== undefined && (!Number.isInteger(request.limit) || request.limit < 1 || request.limit > 100)) {
      throw new Error("custd: archive context limit must be 1 to 100");
    }
    const params = new URLSearchParams();
    if (request.limit !== undefined) params.set("limit", String(request.limit));
    if (request.before) params.set("before", request.before);
    if (request.after) params.set("after", request.after);
    const path = `${messagePath(request.messageUuid)}/context`;
    const search = params.toString();
    const response = await this.request("GET", search ? `${path}?${search}` : path, undefined, options);
    const data = requireRecord(emptyAppNullLists("GET", `/api/v1${path}`, response), context);
    requireString(data, "anchorMessageUuid", context);
    requireObjectList(data, "messages", context);
    return data as unknown as AppMessageContextResponse;
  }

  /** Read archive coverage with the owner's token or the owner's connector bearer. */
  async coverage(options?: RequestOptions): Promise<AppMessageCoverageReport> {
    const path = `${root}/coverage`;
    const response = await this.request("GET", path, undefined, options);
    const data = requireRecord(emptyAppNullLists("GET", `/api/v1${path}`, response), context);
    requireString(data, "status", context);
    requireString(data, "generatedAt", context);
    requireRecord(data.summary, context);
    requireRecord(data.attachments, context);
    connectorStatus(data.connector);
    requireObjectList(data, "chats", context);
    return data as unknown as AppMessageCoverageReport;
  }

  /** List the owner's people for the person search filter. */
  async people(request: AppMessagePeopleRequest = {}, options?: RequestOptions): Promise<AppMessagePeopleResponse> {
    if (request.limit !== undefined && (!Number.isInteger(request.limit) || request.limit < 1 || request.limit > 50)) {
      throw new Error("custd: archive people limit must be 1 to 50");
    }
    const params = new URLSearchParams();
    if (request.query) params.set("query", request.query);
    if (request.limit !== undefined) params.set("limit", String(request.limit));
    const path = `${root}/people`;
    const search = params.toString();
    const response = await this.request("GET", search ? `${path}?${search}` : path, undefined, options);
    const data = requireRecord(emptyAppNullLists("GET", `/api/v1${path}`, response), context);
    requireObjectList(data, "people", context);
    return data as unknown as AppMessagePeopleResponse;
  }

  /** List the owner's conversations for the conversation search filter. */
  async chats(request: AppMessageChatsRequest = {}, options?: RequestOptions): Promise<AppMessageChatsResponse> {
    if (request.limit !== undefined && (!Number.isInteger(request.limit) || request.limit < 1 || request.limit > 50)) {
      throw new Error("custd: archive chats limit must be 1 to 50");
    }
    const params = new URLSearchParams();
    if (request.query) params.set("query", request.query);
    if (request.limit !== undefined) params.set("limit", String(request.limit));
    const path = `${root}/chats`;
    const search = params.toString();
    const response = await this.request("GET", search ? `${path}?${search}` : path, undefined, options);
    const data = requireRecord(emptyAppNullLists("GET", `/api/v1${path}`, response), context);
    requireObjectList(data, "chats", context);
    return data as unknown as AppMessageChatsResponse;
  }

  /** Record keyed sightings of messages from one source into the merge model. */
  async observe(
    request: AppMessageObservationBatch,
    options?: RequestOptions,
  ): Promise<AppMessageObservationBatchResponse> {
    const path = `${root}/observations`;
    const response = await this.request("POST", path, request, options);
    const data = requireRecord(emptyAppNullLists("POST", `/api/v1${path}`, response), context);
    requireObjectList(data, "results", context);
    return data as unknown as AppMessageObservationBatchResponse;
  }

  /** Record correspondent and group chat names seen on one source. */
  async recordContacts(
    request: AppMessageContactBatch,
    options?: RequestOptions,
  ): Promise<AppMessageContactBatchResponse> {
    const data = requireRecord(await this.request("POST", `${root}/contacts`, request, options), context);
    requireInteger(data, "recordedNames", context);
    requireInteger(data, "linkedPeople", context);
    return data as unknown as AppMessageContactBatchResponse;
  }

  /** Import the owner's contact cards as people across every source. */
  async importAddressBook(
    request: AppMessageAddressBookRequest,
    options?: RequestOptions,
  ): Promise<AppMessageAddressBookResponse> {
    const data = requireRecord(await this.request("POST", `${root}/people/address-book`, request, options), context);
    for (const field of ["created", "updated", "merged", "conflicts", "linkedSenders"]) {
      requireInteger(data, field, context);
    }
    return data as unknown as AppMessageAddressBookResponse;
  }

  /** Record that each pair of addresses on one source account names the same correspondent or chat. */
  async linkAliases(request: AppMessageAliasBatch, options?: RequestOptions): Promise<AppMessageAliasBatchResponse> {
    const path = `${root}/aliases`;
    const response = await this.request("POST", path, request, options);
    const data = requireRecord(emptyAppNullLists("POST", `/api/v1${path}`, response), context);
    requireObjectList(data, "results", context);
    return data as unknown as AppMessageAliasBatchResponse;
  }

  async deleteSource(source: AppMessageSource, options?: RequestOptions): Promise<AppMessageDeleteSourceResponse> {
    const data = requireRecord(
      await this.request("DELETE", `${root}/sources/${encodeURIComponent(source)}`, undefined, options),
      context,
    );
    requireString(data, "source", context);
    requireInteger(data, "deletedCount", context);
    return data as unknown as AppMessageDeleteSourceResponse;
  }

  async uploadMedia(upload: AppMessageMediaUpload, options?: RequestOptions): Promise<AppMessageMediaMetadata> {
    if (upload.image.byteLength === 0 || upload.image.byteLength > maxMediaBytes) {
      throw new Error("custd: archive image must contain 1 byte to 10 MiB");
    }
    if (
      upload.sourceGeneration !== undefined &&
      (!Number.isSafeInteger(upload.sourceGeneration) || upload.sourceGeneration < 1)
    ) {
      throw new Error("custd: archive source generation must be a positive safe integer");
    }
    const data = requireRecord(
      await this.request(
        "PUT",
        `${messagePath(upload.messageUuid)}/media`,
        upload.image,
        options,
        upload.sourceGeneration === undefined
          ? undefined
          : { "X-Custd-Source-Generation": String(upload.sourceGeneration) },
      ),
      context,
    );
    requireString(data, "mediaUuid", context);
    requireString(data, "contentType", context);
    requireInteger(data, "byteCount", context);
    requireString(data, "ocrStatus", context);
    requireString(requireRecord(data.thumbnail, context), "status", context);
    return data as unknown as AppMessageMediaMetadata;
  }

  /** Read one original attachment: a JPEG, PNG or PDF, as the server's content type says. */
  async downloadMedia(ref: AppMessageMediaRef, options?: RequestOptions): Promise<AppMessageMedia> {
    return this.downloadFile(mediaPath(ref), "archive attachment", originalTypes, options);
  }

  /** Read the verified thumbnail of one archive image; Custd answers not found until it exists. */
  async downloadThumbnail(ref: AppMessageMediaRef, options?: RequestOptions): Promise<AppMessageMedia> {
    return this.downloadFile(`${mediaPath(ref)}/thumbnail`, "archive thumbnail", thumbnailTypes, options);
  }

  private async downloadFile(
    path: string,
    noun: string,
    allowed: readonly AppMessageMedia["contentType"][],
    options?: RequestOptions,
  ): Promise<AppMessageMedia> {
    const response = await this.download(path, options);
    const contentType = allowed.find((type) => type === response.headers.get("content-type"));
    if (contentType === undefined || Number(response.headers.get("content-length")) > maxMediaBytes) {
      await response.body?.cancel();
      throw new Error(`custd: ${noun} must be ${allowed.join(", ")} and at most 10 MiB`);
    }
    const image = new Uint8Array(await response.arrayBuffer());
    if (image.byteLength === 0 || image.byteLength > maxMediaBytes) {
      throw new Error(`custd: ${noun} must contain 1 byte to 10 MiB`);
    }
    return { contentType, image };
  }
}

function mediaPath(ref: AppMessageMediaRef): string {
  return `${messagePath(ref.messageUuid)}/media/${encodeURIComponent(ref.mediaUuid)}`;
}

function connectorStatus(value: unknown): AppMessageConnectorStatus {
  const data = requireRecord(value, context);
  requireString(data, "state", context);
  return data as unknown as AppMessageConnectorStatus;
}
