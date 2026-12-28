import type {
  ListSupportTicketsResponse,
  OpenSupportTicketResponse,
  SupportPublicTicketSummary,
  SupportRequester,
} from "./account-help.js";
import { type CustdDownloadStream, responseDownloadStream } from "./download-stream.js";
import type { ProblemDetails } from "./index.js";
import type { RequestOptions } from "./request.js";

/** Support API problem codes returned by support-api. */
export const SUPPORT_ERROR_CODES = {
  NOT_ENABLED: "support_not_enabled",
  NOT_FOUND: "not_found",
  TICKET_CLOSED: "ticket_closed",
  TICKET_CHANGED: "ticket_changed",
  TOO_MANY_OPEN_TICKETS: "too_many_open_tickets",
  TOO_MANY_MESSAGES: "too_many_messages",
  KEY_REUSED: "key_reused",
  FILE_TYPE_REFUSED: "file_type_refused",
  FILE_TOO_LARGE: "file_too_large",
  REPLY_ALREADY_SENT: "reply_already_sent",
  FILES_TOO_LARGE: "files_too_large",
  TAG_NAME_TAKEN: "tag_name_taken",
  TOO_MANY_TAGS: "too_many_tags",
  SAVED_REPLY_TITLE_TAKEN: "saved_reply_title_taken",
  TOO_MANY_SAVED_REPLIES: "too_many_saved_replies",
  TICKET_NOT_WAITING: "ticket_not_waiting",
  TICKET_MERGED: "ticket_merged",
  DIFFERENT_CUSTOMER: "different_customer",
  HOLDS_MERGED_TICKETS: "holds_merged_tickets",
  UNAVAILABLE: "unavailable",
} as const;

export type SupportResponseSender = (
  method: string,
  path: string,
  body?: unknown,
  options?: RequestOptions,
  headers?: Record<string, string>,
) => Promise<Response>;

export type SupportAccount = {
  id: string;
  name?: string;
};

export type SupportActorUser = {
  id: string;
  name?: string;
  email?: string;
  emailVerified?: boolean;
};

export type SupportActor = {
  account: SupportAccount;
  user: SupportActorUser;
};

export type SupportTicketLink = {
  linkUuid?: string;
  kind: string;
  id: string;
  label?: string;
  url?: string;
  appEnvironmentUuid?: string;
  consolePath?: string;
  staffOnly?: boolean;
  createdAt?: string;
};

export type OpenSupportTicketRequest = {
  account: SupportAccount;
  user: SupportActorUser;
  subject: string;
  text: string;
  mailboxUuid?: string;
  links?: SupportTicketLink[];
  attachmentUuids?: string[];
};

export type ListSupportTicketsQuery = {
  accountId: string;
  userId?: string;
  status?: string;
  limit?: number;
  cursor?: string;
};

export type SupportPublicTicketDetail = {
  ticket: SupportPublicTicketSummary;
  participants: SupportRequester[];
  links: SupportTicketLink[];
};

export type SupportPublicMessage = {
  messageUuid: string;
  ticketUuid: string;
  sequence: number;
  authorKind: string;
  authorExternalId?: string;
  authorName: string;
  sourceSlug: string;
  text: string;
  attachments?: SupportAttachment[] | null;
  createdAt: string;
};

export type ListSupportMessagesResponse = {
  items: SupportPublicMessage[];
};

export type AddSupportMessageRequest = {
  accountId: string;
  user: SupportActorUser;
  text: string;
  attachmentUuids?: string[];
};

export type ResolveSupportTicketRequest = {
  accountId: string;
  user: SupportActorUser;
};

export type MarkSupportTicketReadRequest = {
  accountId: string;
  userId: string;
  lastReadSequence: number;
};

export type SupportAttachment = {
  attachmentUuid: string;
  ticketUuid?: string;
  messageUuid?: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
  createdAt: string;
};

export type CreateSupportDownloadLinkInput = {
  accountId?: string;
  disposition?: string;
  ttlSeconds?: number;
};

export type SupportDownloadLink = {
  url: string;
  expiresAt: string;
  attachmentUuid: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
  disposition: string;
};

export type SupportErasureSummary = {
  deskUuid: string;
  environmentUuid?: string;
  accountUuid: string;
  erasedTickets: number;
  deletedFiles: number;
  deletedInboundMessages: number;
  invalidatedExports: number;
};

/** Held emails that share one reason, such as `rate_limited` or `daily_cap`. */
export type SupportHeldReason = {
  reason: string;
  count: number;
};

export type SupportDesk = {
  deskUuid: string;
  name: string;
  enabled: boolean;
  retentionDays: number;
  autoResolveDays: number;
  autoCloseDays: number;
  reminderHours: number | null;
  heldCount?: number;
  heldReasons?: SupportHeldReason[] | null;
  createdAt: string;
  updatedAt: string;
};

export type ListSupportDesksResponse = {
  items: SupportDesk[];
};

export type CreateSupportDeskRequest = {
  name: string;
  enabled?: boolean;
  retentionDays?: number;
  autoResolveDays?: number;
  autoCloseDays?: number;
  reminderHours?: number;
  defaultMailboxName?: string;
  defaultSenderName?: string;
};

export type SupportMailboxSource = {
  sourceUuid: string;
  mailboxUuid: string;
  sourceSlug: string;
  state: string;
  intakeAddress?: string;
  lastItemReceivedAt?: string;
  lastError?: string;
  testVerified?: boolean;
  heldCount?: number;
  createdAt: string;
  updatedAt?: string;
};

export type SupportMailbox = {
  mailboxUuid: string;
  deskUuid: string;
  name: string;
  senderName: string;
  replyDomain?: string | null;
  staffNoticeMode: string;
  isDefault: boolean;
  sources?: SupportMailboxSource[] | null;
  heldCount?: number;
  createdAt: string;
  updatedAt: string;
};

export type SupportDeskEnvironment = {
  deskUuid: string;
  environmentUuid: string;
  appName: string;
  createdAt: string;
  updatedAt: string;
};

export type ListSupportEnvironmentsResponse = {
  items: SupportDeskEnvironment[];
};

export type ConnectSupportEnvironmentRequest = {
  appName?: string;
};

export type AddSupportMailboxSourceRequest = {
  sourceSlug?: string;
};

export type TestSupportMailboxSourceRequest = {
  forwardEmail: string;
};

export type SupportSourceTestResponse = {
  sourceUuid: string;
  sentTo: string;
  messageId: string;
  sentAt: string;
};

/** Why one held email could not be opened; `code` is absent when Custd was at fault. */
export type SupportHeldMailFailure = {
  inboundUuid: string;
  code?: string;
  message: string;
};

export type SupportOpenHeldMailResponse = {
  openedCount: number;
  tickets: SupportStaffTicket[];
  /** Every held email that did not become a ticket. */
  failedCount: number;
  failures: SupportHeldMailFailure[] | null;
};

export type CreateSupportTicketLinkRequest = {
  kind: string;
  targetUuid: string;
};

export type MoveSupportTicketMailboxRequest = {
  mailboxUuid: string;
};

export type LinkSupportTicketAccountRequest = {
  environmentUuid: string;
  accountId: string;
  accountName?: string;
};

export type SupportRequesterSummary = {
  requester: SupportRequester;
  ticketCount: number;
};

export type ListSupportRequestersResponse = {
  items: SupportRequesterSummary[];
};

export type CreateSupportDeskResponse = {
  desk: SupportDesk;
  defaultMailbox: SupportMailbox;
};

export type SupportEnvironmentNoticeStaff = {
  environmentUuid: string;
  staffUserUuids: string[];
};

export type SupportDeskSettings = {
  desk: SupportDesk;
  environmentNoticeStaff: SupportEnvironmentNoticeStaff[];
};

export type UpdateSupportDeskSettingsInput = {
  name?: string;
  enabled?: boolean;
  retentionDays?: number;
  autoResolveDays?: number;
  autoCloseDays?: number;
  clearReminderHours?: boolean;
  reminderHours?: number;
  environmentNoticeStaff?: SupportEnvironmentNoticeStaff[];
};

/** Today's use (UTC day) of the desk's busiest environment for each counter. */
export type SupportDeskUsage = {
  day: string;
  ticketsOpened: number;
  messagesCount: number;
  emailsSent: number;
  attachmentBytes: number;
};

/** Daily limits of one environment on a desk. */
export type SupportFairUseCaps = {
  maxTicketsPerDay: number;
  maxMessagesPerDay: number;
  maxEmailsPerDay: number;
  maxAttachmentBytesPerDay: number;
};

export type SupportDeskStatus = {
  oldestWaitingEmailAt?: string;
  failedDeliveryCount: number;
  lastInboundReplyAt?: string;
  usageToday: SupportDeskUsage;
  fairUseCaps: SupportFairUseCaps;
  betaFreeTier: boolean;
};

export type SupportTicketEmailStaffMember = {
  userUuid: string;
  name: string;
  email: string;
  enabled: boolean;
};

export type SupportTicketEmailStaff = {
  items: SupportTicketEmailStaffMember[];
  everyoneTurnedOff: boolean;
};

export type ListSupportMailboxesResponse = {
  items: SupportMailbox[];
};

export type CreateSupportMailboxRequest = {
  name: string;
  senderName?: string;
  replyDomain?: string | null;
  staffNoticeMode?: string;
};

export type UpdateSupportMailboxRequest = {
  name?: string;
  senderName?: string;
  clearReplyDomain?: boolean;
  replyDomain?: string | null;
  staffNoticeMode?: string;
};

export type ListSupportQueueQuery = {
  view?: string;
  status?: string;
  deskUuid?: string;
  environmentUuid?: string;
  mailboxUuid?: string;
  source?: string;
  query?: string;
  errorUuid?: string;
  /** A tag's name, matched without case. */
  tag?: string;
  /** A ticket UUID. Lists only the tickets it can be merged into. */
  mergeFor?: string;
  limit?: number;
  cursor?: string;
};

export type SupportStaffTicket = {
  ticketUuid: string;
  deskUuid: string;
  number: number;
  mailboxUuid: string;
  sourceSlug: string;
  environmentUuid?: string;
  appName?: string;
  statusSlug: string;
  isInternal: boolean;
  senderUnverified?: boolean;
  accountUuid?: string;
  accountId?: string;
  accountName?: string;
  requesterUuid?: string;
  requesterName?: string;
  requesterEmail?: string;
  assigneeUserUuid?: string;
  assigneeName?: string;
  openedAt: string;
  firstStaffReplyAt?: string;
  lastMessageAt: string;
  resolvedAt?: string;
  closedAt?: string;
  waitingSince?: string;
  remindedAt?: string;
  lastSequence: number;
  subject: string;
  hasFailedDelivery?: boolean;
  priority?: SupportTicketPriority;
  /** A past time means the ticket came back by itself. */
  snoozedUntil?: string;
  /** Filled in the queue and in a ticket's detail, not by calls that change a ticket. */
  tags?: SupportTag[];
  /** The ticket that was kept when this one was merged. */
  mergedInto?: SupportTicketRef;
};

/** An urgent ticket comes first among those waiting. */
export type SupportTicketPriority = "normal" | "urgent";

/** Another ticket of the same customer. */
export type SupportTicketRef = {
  ticketUuid: string;
  number: number;
  subject: string;
};

export type SupportTag = {
  tagUuid: string;
  name: string;
};

/** One of a desk's tags, with the number of tickets that have it. */
export type SupportDeskTag = SupportTag & {
  ticketCount: number;
};

export type ListSupportTagsResponse = {
  tags: SupportDeskTag[];
};

export type RenameSupportTagRequest = {
  name: string;
};

/** Tags to add and remove by name. A new name is created. */
export type ChangeSupportTicketTagsRequest = {
  add?: string[];
  remove?: string[];
};

export type SupportTicketTagsResponse = {
  tags: SupportTag[];
};

/** A text the team sends often. */
export type SupportSavedReply = {
  savedReplyUuid: string;
  title: string;
  text: string;
  updatedAt: string;
};

export type ListSupportSavedRepliesResponse = {
  savedReplies: SupportSavedReply[];
};

/** The whole of a saved reply. Fill in `{name}` yourself before sending its text. */
export type SupportSavedReplyRequest = {
  title: string;
  text: string;
};

export type SetSupportTicketPriorityRequest = {
  priority: SupportTicketPriority;
};

export type SnoozeSupportTicketRequest = {
  /** An ISO 8601 time in the next year. */
  until: string;
};

export type MergeSupportTicketRequest = {
  /** The ticket to keep. It must belong to the same customer. */
  intoTicketUuid: string;
};

export type SupportStaffQueueItem = {
  ticket: SupportStaffTicket;
  deskName: string;
  mailboxName: string;
  unreadCount: number;
  hasFailedDelivery?: boolean;
  /** Another member of staff has the ticket open. */
  colleagueViewing?: boolean;
};

export type ListSupportQueueResponse = {
  items: SupportStaffQueueItem[];
  totalCount: number;
  nextCursor?: string;
  heldCount?: number;
  heldSourceUuid?: string;
  heldDeskUuid?: string;
  heldReasons?: SupportHeldReason[] | null;
};

export type OpenSupportStaffTicketRequest = {
  isInternal?: boolean;
  environmentUuid?: string;
  mailboxUuid?: string;
  account?: SupportAccount;
  user?: SupportActorUser;
  subject: string;
  text: string;
  links?: SupportTicketLink[];
  attachmentUuids?: string[];
};

export type SupportStaffMessage = {
  messageUuid: string;
  ticketUuid: string;
  sequence: number;
  kindSlug: string;
  authorKind: string;
  authorName: string;
  sourceSlug: string;
  text: string;
  assistantDrafted?: boolean;
  createdAt: string;
};

export type SupportStaffTicketEvent = {
  eventUuid: string;
  eventType: string;
  actorKind: string;
  actorId: string;
  actorName: string;
  details?: Record<string, unknown>;
  createdAt: string;
};

export type SupportStaffDraft = {
  draftUuid: string;
  kindSlug: string;
  text: string;
  writtenBy: string;
  /** The assistant's draft, which every staff member on the desk sees. */
  shared: boolean;
  updatedAt: string;
};

export type SupportActiveWriter = {
  staffUserUuid: string;
  authorName?: string;
  kindSlug: string;
  updatedAt: string;
};

export type SupportDelivery = {
  deliveryUuid: string;
  ticketUuid: string;
  messageUuid: string;
  recipientEmail: string;
  stateSlug: string;
  reason?: string;
  sentAt?: string;
  failedAt?: string;
  createdAt: string;
};

export type SupportStaffTicketDetail = {
  ticket: SupportStaffTicket;
  participants: SupportRequester[];
  messages: SupportStaffMessage[];
  events: SupportStaffTicketEvent[];
  links: SupportTicketLink[];
  drafts: SupportStaffDraft[];
  activeWriters: SupportActiveWriter[];
  deliveries: SupportDelivery[];
  attachments: SupportAttachment[];
  unreadCount: number;
  viewers?: SupportTicketViewer[];
  replyRules?: SupportReplyRules;
  /** Tickets merged into this one. */
  mergedFrom?: SupportTicketRef[];
};

export type ReplySupportStaffTicketRequest = {
  text: string;
  attachmentUuids?: string[];
  assistantDrafted?: boolean;
  expectedLastSequence?: number;
};

/** Another member of staff who has the ticket open. */
export type SupportTicketViewer = {
  staffUserUuid: string;
  name?: string;
  seenAt: string;
};

/** What the ticket's channel allows in a public reply. */
export type SupportReplyRules = {
  /** How a public reply reaches the customer. */
  channelSlug: "email" | "product";
  maxTextChars: number;
  maxFiles: number;
  maxFileBytes: number;
  /** Size limit for all the files on one reply together. */
  maxTotalFileBytes: number;
  /** True for chat, where the customer may answer at once. */
  stayAfterSend: boolean;
};

/** One person a ticket can be assigned to. */
export type SupportStaffMember = {
  userUuid: string;
  name: string;
  isYou: boolean;
};

export type ListSupportStaffResponse = {
  items: SupportStaffMember[];
};

/** The company's open tickets, counted for the caller. */
export type SupportQueueSummary = {
  waiting: number;
  mine: number;
  unassigned: number;
  /** Tickets out of sight until a time. They are in no other count. */
  snoozed: number;
  /** Tickets waiting on support that are the caller's or nobody's and hold something unread. */
  unread: number;
};

/** Lets a page hear that the company's tickets changed. It carries no ticket content. */
export type SupportQueueLiveGrant = {
  channel: string;
  token: string;
  expiresAt: string;
};

export type ScheduleSupportStaffReplyRequest = ReplySupportStaffTicketRequest & {
  /** Resolve the ticket once the reply is sent. */
  resolve?: boolean;
};

/** A reply that is waiting to be sent. */
export type SupportScheduledReply = {
  scheduledReplyUuid: string;
  ticketUuid: string;
  sendAt: string;
  text: string;
  attachmentUuids: string[];
  resolve: boolean;
};

export type AddSupportStaffNoteRequest = {
  text: string;
  attachmentUuids?: string[];
};

export type AssignSupportTicketRequest = {
  assigneeUserUuid: string | null;
  assigneeName?: string;
};

export type SaveSupportDraftRequest = {
  kindSlug: string;
  text: string;
  writtenBy?: string;
};

export type SupportExportCounts = {
  tickets: number;
  messages: number;
  events: number;
  requesters: number;
  accounts: number;
  files: number;
};

export type SupportExportManifest = {
  formatVersion: string;
  exportedAt: string;
  scope: string;
  deskUuid: string;
  accountUuid?: string;
  counts: SupportExportCounts;
  checksums: Record<string, string>;
};

export type SupportExport = {
  exportUuid: string;
  deskUuid: string;
  status: string;
  manifest?: SupportExportManifest;
  error?: string;
  createdAt: string;
  expiresAt: string;
};

/** Typed error returned by the Support Desk SDK carrying problem code and availability status. */
export class SupportError extends Error {
  readonly name = "SupportError";
  readonly status: number | null;
  readonly code: string;
  readonly detail: string;
  readonly traceId: string;
  readonly retryAfterSeconds?: number;
  readonly problem?: ProblemDetails;
  readonly currentLastSequence?: number;
  readonly newerMessages?: SupportStaffMessage[];
  readonly cause?: unknown;

  constructor(params: {
    status: number | null;
    code: string;
    detail?: string;
    traceId?: string;
    retryAfterSeconds?: number;
    problem?: ProblemDetails;
    currentLastSequence?: number;
    newerMessages?: SupportStaffMessage[];
    cause?: unknown;
  }) {
    const detail = params.detail || params.problem?.detail || params.problem?.title || "support request failed";
    super(`custd support: ${detail} [code=${params.code}]`);
    this.status = params.status;
    this.code = params.code;
    this.detail = detail;
    this.traceId = params.traceId ?? params.problem?.traceId ?? "";
    this.retryAfterSeconds = params.retryAfterSeconds;
    this.problem = params.problem;
    this.currentLastSequence = params.currentLastSequence;
    this.newerMessages = params.newerMessages;
    this.cause = params.cause;
  }

  /** True when support-api could not be reached or answered with 5xx / `unavailable`. */
  get unavailable(): boolean {
    return this.status === null || this.status >= 500 || this.code === SUPPORT_ERROR_CODES.UNAVAILABLE;
  }
}

/** Returns true when err is a SupportError reporting an unavailable support service. */
export function isSupportUnavailableError(err: unknown): boolean {
  return err instanceof SupportError && err.unavailable;
}

/**
 * Decodes a verified Custd sign-in JWT into a Support account and acting user, refusing any
 * token whose environment claim is missing or does not match `expectedEnvironmentUuid`.
 */
export function supportActorFromSignInToken(token: string, expectedEnvironmentUuid: string): SupportActor {
  const expectedEnv = expectedEnvironmentUuid.trim();
  if (!expectedEnv) {
    throw new Error("custd support: expectedEnvironmentUuid is required");
  }
  const claims = decodeJwtPayload(token);
  const tokenEnv = firstStringClaim(claims, ["env_id", "environment_id", "environmentId"]);
  if (!tokenEnv) {
    throw new Error("custd support: sign-in token is missing environment claim");
  }
  if (tokenEnv.toLowerCase() !== expectedEnv.toLowerCase()) {
    throw new Error(
      `custd support: sign-in token environment "${tokenEnv}" does not match expected environment "${expectedEnv}"`,
    );
  }
  const accountId = firstStringClaim(claims, [
    "org_id",
    "organisation_id",
    "organization_id",
    "orgId",
    "organisationId",
  ]);
  if (!accountId) {
    throw new Error("custd support: sign-in token is missing organisation/account claim");
  }
  const userId = firstStringClaim(claims, ["user_id", "sub", "userId"]);
  if (!userId) {
    throw new Error("custd support: sign-in token is missing user claim");
  }
  const accountName = firstStringClaim(claims, [
    "org_name",
    "organisation_name",
    "organization_name",
    "orgName",
    "organisationName",
  ]);
  const userName = firstStringClaim(claims, ["name", "display_name", "preferred_username"]);
  const email = firstStringClaim(claims, ["email"]);
  const emailVerified = firstBoolClaim(claims, ["email_verified", "emailVerified"]);

  return {
    account: {
      id: accountId,
      ...(accountName ? { name: accountName } : {}),
    },
    user: {
      id: userId,
      ...(userName ? { name: userName } : {}),
      ...(email ? { email } : {}),
      emailVerified,
    },
  };
}

/** Client-server Support Desk client scoped to a single project environment UUID. */
export class SupportEnvironmentClient {
  constructor(
    private readonly send: SupportResponseSender,
    private readonly environmentUuid: string,
  ) {}

  private envPath(suffix: string): string {
    const env = this.environmentUuid.trim();
    if (!env) {
      throw new Error("custd support: environmentUuid is required");
    }
    return `/support/environments/${encodeURIComponent(env)}${suffix}`;
  }

  openTicket(request: OpenSupportTicketRequest, options?: RequestOptions): Promise<OpenSupportTicketResponse> {
    return supportJson<OpenSupportTicketResponse>(this.send, "POST", this.envPath("/tickets"), request, options);
  }

  listTickets(query: ListSupportTicketsQuery, options?: RequestOptions): Promise<ListSupportTicketsResponse> {
    const accountId = query.accountId.trim();
    if (!accountId) {
      throw new Error("custd support: accountId is required");
    }
    const qs = buildQuery({
      accountId,
      userId: query.userId,
      status: query.status,
      limit: query.limit,
      cursor: query.cursor,
    });
    return supportJson<ListSupportTicketsResponse>(
      this.send,
      "GET",
      `${this.envPath("/tickets")}${qs}`,
      undefined,
      options,
    );
  }

  getTicket(
    ticketUuid: string,
    accountId: string,
    options?: RequestOptions & { userId?: string },
  ): Promise<SupportPublicTicketDetail> {
    const qs = buildQuery({ accountId: requireId(accountId, "accountId"), userId: options?.userId });
    return supportJson<SupportPublicTicketDetail>(
      this.send,
      "GET",
      `${this.envPath(`/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}`)}${qs}`,
      undefined,
      options,
    );
  }

  listMessages(
    ticketUuid: string,
    accountId: string,
    options?: RequestOptions & { userId?: string },
  ): Promise<ListSupportMessagesResponse> {
    const qs = buildQuery({ accountId: requireId(accountId, "accountId"), userId: options?.userId });
    return supportJson<ListSupportMessagesResponse>(
      this.send,
      "GET",
      `${this.envPath(`/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/messages`)}${qs}`,
      undefined,
      options,
    );
  }

  addMessage(
    ticketUuid: string,
    request: AddSupportMessageRequest,
    options?: RequestOptions,
  ): Promise<SupportPublicMessage> {
    return supportJson<SupportPublicMessage>(
      this.send,
      "POST",
      this.envPath(`/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/messages`),
      request,
      options,
    );
  }

  resolveTicket(
    ticketUuid: string,
    request: ResolveSupportTicketRequest,
    options?: RequestOptions,
  ): Promise<SupportPublicTicketSummary> {
    return supportJson<SupportPublicTicketSummary>(
      this.send,
      "POST",
      this.envPath(`/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/resolve`),
      request,
      options,
    );
  }

  async markRead(ticketUuid: string, request: MarkSupportTicketReadRequest, options?: RequestOptions): Promise<void> {
    await supportVoid(
      this.send,
      "PUT",
      this.envPath(`/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/read`),
      request,
      options,
    );
  }

  uploadAttachment(
    accountId: string,
    filename: string,
    data: Uint8Array,
    options?: RequestOptions,
  ): Promise<SupportAttachment> {
    const acc = requireId(accountId, "accountId");
    const name = requireId(filename, "filename");
    const { boundary, payload } = buildMultipartAttachment(acc, name, data);
    return supportJson<SupportAttachment>(this.send, "POST", this.envPath("/attachments"), payload, options, {
      "Content-Type": `multipart/form-data; boundary=${boundary}`,
    });
  }

  createAttachmentLink(
    attachmentUuid: string,
    request: CreateSupportDownloadLinkInput,
    options?: RequestOptions,
  ): Promise<SupportDownloadLink> {
    return supportJson<SupportDownloadLink>(
      this.send,
      "POST",
      this.envPath(`/attachments/${encodeURIComponent(requireId(attachmentUuid, "attachmentUuid"))}/link`),
      request,
      options,
    );
  }

  async exportAccount(accountId: string, options?: RequestOptions): Promise<Uint8Array> {
    const response = await supportExchange(
      this.send,
      "GET",
      this.envPath(`/accounts/${encodeURIComponent(requireId(accountId, "accountId"))}/export`),
      undefined,
      options,
      { Accept: "application/zip" },
    );
    return new Uint8Array(await response.arrayBuffer());
  }

  eraseAccount(accountId: string, options?: RequestOptions): Promise<SupportErasureSummary> {
    return supportJson<SupportErasureSummary>(
      this.send,
      "DELETE",
      this.envPath(`/accounts/${encodeURIComponent(requireId(accountId, "accountId"))}`),
      undefined,
      options,
    );
  }

  anonymiseRequester(requesterId: string, options?: RequestOptions): Promise<SupportRequester> {
    return supportJson<SupportRequester>(
      this.send,
      "POST",
      this.envPath(`/requesters/${encodeURIComponent(requireId(requesterId, "requesterId"))}/anonymise`),
      undefined,
      options,
    );
  }
}

/** Staff and administrator Support Desk client, plus factory for environment-scoped clients. */
export class SupportClient {
  constructor(private readonly send: SupportResponseSender) {}

  /** Returns a client-server Support client keyed to one project environment UUID. */
  environment(environmentUuid: string): SupportEnvironmentClient {
    return new SupportEnvironmentClient(this.send, environmentUuid);
  }

  listDesks(options?: RequestOptions): Promise<ListSupportDesksResponse> {
    return supportJson<ListSupportDesksResponse>(this.send, "GET", "/support/desks", undefined, options);
  }

  createDesk(request: CreateSupportDeskRequest, options?: RequestOptions): Promise<CreateSupportDeskResponse> {
    return supportJson<CreateSupportDeskResponse>(this.send, "POST", "/support/desks", request, options);
  }

  listQueue(query?: ListSupportQueueQuery, options?: RequestOptions): Promise<ListSupportQueueResponse> {
    const qs = buildQuery({
      view: query?.view,
      status: query?.status,
      deskUuid: query?.deskUuid,
      environmentUuid: query?.environmentUuid,
      mailboxUuid: query?.mailboxUuid,
      source: query?.source,
      q: query?.query,
      errorUuid: query?.errorUuid,
      tag: query?.tag,
      mergeFor: query?.mergeFor,
      limit: query?.limit,
      cursor: query?.cursor,
    });
    return supportJson<ListSupportQueueResponse>(this.send, "GET", `/support/queue${qs}`, undefined, options);
  }

  /** Everyone in the company a ticket can be assigned to. */
  listStaff(options?: RequestOptions): Promise<ListSupportStaffResponse> {
    return supportJson<ListSupportStaffResponse>(this.send, "GET", "/support/staff", undefined, options);
  }

  getQueueSummary(options?: RequestOptions): Promise<SupportQueueSummary> {
    return supportJson<SupportQueueSummary>(this.send, "GET", "/support/queue/summary", undefined, options);
  }

  /** A short-lived grant for `watchChannel`, to hear when the company's tickets change. */
  createQueueLiveGrant(options?: RequestOptions): Promise<SupportQueueLiveGrant> {
    return supportJson<SupportQueueLiveGrant>(this.send, "POST", "/support/queue/live-grant", undefined, options);
  }

  getDeskSettings(deskUuid: string, options?: RequestOptions): Promise<SupportDeskSettings> {
    return supportJson<SupportDeskSettings>(this.send, "GET", `${deskPath(deskUuid)}/settings`, undefined, options);
  }

  updateDeskSettings(
    deskUuid: string,
    request: UpdateSupportDeskSettingsInput,
    options?: RequestOptions,
  ): Promise<SupportDeskSettings> {
    return supportJson<SupportDeskSettings>(this.send, "PUT", `${deskPath(deskUuid)}/settings`, request, options);
  }

  getDeskStatus(deskUuid: string, options?: RequestOptions): Promise<SupportDeskStatus> {
    return supportJson<SupportDeskStatus>(this.send, "GET", `${deskPath(deskUuid)}/status`, undefined, options);
  }

  /** Lists who can get emails about new and unassigned tickets, and whether each person does. */
  listTicketEmailStaff(options?: RequestOptions): Promise<SupportTicketEmailStaff> {
    return supportJson<SupportTicketEmailStaff>(this.send, "GET", "/support/ticket-emails/staff", undefined, options);
  }

  /** Turns emails about new and unassigned tickets on or off for one person. */
  setTicketEmailStaff(userUuid: string, enabled: boolean, options?: RequestOptions): Promise<SupportTicketEmailStaff> {
    return supportJson<SupportTicketEmailStaff>(
      this.send,
      "PUT",
      `/support/ticket-emails/staff/${encodeURIComponent(requireId(userUuid, "userUuid"))}`,
      { enabled },
      options,
    );
  }

  listMailboxes(deskUuid: string, options?: RequestOptions): Promise<ListSupportMailboxesResponse> {
    return supportJson<ListSupportMailboxesResponse>(
      this.send,
      "GET",
      `${deskPath(deskUuid)}/mailboxes`,
      undefined,
      options,
    );
  }

  createMailbox(
    deskUuid: string,
    request: CreateSupportMailboxRequest,
    options?: RequestOptions,
  ): Promise<SupportMailbox> {
    return supportJson<SupportMailbox>(this.send, "POST", `${deskPath(deskUuid)}/mailboxes`, request, options);
  }

  updateMailbox(
    deskUuid: string,
    mailboxUuid: string,
    request: UpdateSupportMailboxRequest,
    options?: RequestOptions,
  ): Promise<SupportMailbox> {
    return supportJson<SupportMailbox>(
      this.send,
      "PATCH",
      `${deskPath(deskUuid)}/mailboxes/${encodeURIComponent(requireId(mailboxUuid, "mailboxUuid"))}`,
      request,
      options,
    );
  }

  listDeskEnvironments(deskUuid: string, options?: RequestOptions): Promise<ListSupportEnvironmentsResponse> {
    return supportJson<ListSupportEnvironmentsResponse>(
      this.send,
      "GET",
      `${deskPath(deskUuid)}/environments`,
      undefined,
      options,
    );
  }

  connectDeskEnvironment(
    deskUuid: string,
    environmentUuid: string,
    request?: ConnectSupportEnvironmentRequest,
    options?: RequestOptions,
  ): Promise<SupportDeskEnvironment> {
    return supportJson<SupportDeskEnvironment>(
      this.send,
      "PUT",
      `${deskPath(deskUuid)}/environments/${encodeURIComponent(requireId(environmentUuid, "environmentUuid"))}`,
      request ?? {},
      options,
    );
  }

  async disconnectDeskEnvironment(deskUuid: string, environmentUuid: string, options?: RequestOptions): Promise<void> {
    await supportVoid(
      this.send,
      "DELETE",
      `${deskPath(deskUuid)}/environments/${encodeURIComponent(requireId(environmentUuid, "environmentUuid"))}`,
      undefined,
      options,
    );
  }

  addMailboxSource(
    deskUuid: string,
    mailboxUuid: string,
    request?: AddSupportMailboxSourceRequest,
    options?: RequestOptions,
  ): Promise<SupportMailboxSource> {
    return supportJson<SupportMailboxSource>(
      this.send,
      "POST",
      `${deskPath(deskUuid)}/mailboxes/${encodeURIComponent(requireId(mailboxUuid, "mailboxUuid"))}/sources`,
      request ?? {},
      options,
    );
  }

  async deleteMailboxSource(deskUuid: string, sourceUuid: string, options?: RequestOptions): Promise<void> {
    await supportVoid(
      this.send,
      "DELETE",
      `${deskPath(deskUuid)}/sources/${encodeURIComponent(requireId(sourceUuid, "sourceUuid"))}`,
      undefined,
      options,
    );
  }

  testMailboxSource(
    deskUuid: string,
    sourceUuid: string,
    request: TestSupportMailboxSourceRequest,
    options?: RequestOptions,
  ): Promise<SupportSourceTestResponse> {
    return supportJson<SupportSourceTestResponse>(
      this.send,
      "POST",
      `${deskPath(deskUuid)}/sources/${encodeURIComponent(requireId(sourceUuid, "sourceUuid"))}/test`,
      request,
      options,
    );
  }

  openHeldMailboxMail(
    deskUuid: string,
    sourceUuid: string,
    options?: RequestOptions,
  ): Promise<SupportOpenHeldMailResponse> {
    return supportJson<SupportOpenHeldMailResponse>(
      this.send,
      "POST",
      `${deskPath(deskUuid)}/sources/${encodeURIComponent(requireId(sourceUuid, "sourceUuid"))}/open-held`,
      undefined,
      options,
    );
  }

  openStaffTicket(
    deskUuid: string,
    request: OpenSupportStaffTicketRequest,
    options?: RequestOptions,
  ): Promise<OpenSupportTicketResponse> {
    return supportJson<OpenSupportTicketResponse>(
      this.send,
      "POST",
      `${deskPath(deskUuid)}/staff/tickets`,
      request,
      options,
    );
  }

  getStaffTicket(deskUuid: string, ticketUuid: string, options?: RequestOptions): Promise<SupportStaffTicketDetail> {
    return supportJson<SupportStaffTicketDetail>(
      this.send,
      "GET",
      `${deskPath(deskUuid)}/staff/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}`,
      undefined,
      options,
    );
  }

  replyStaffTicket(
    deskUuid: string,
    ticketUuid: string,
    request: ReplySupportStaffTicketRequest,
    options?: RequestOptions,
  ): Promise<SupportStaffMessage> {
    return supportJson<SupportStaffMessage>(
      this.send,
      "POST",
      `${deskPath(deskUuid)}/staff/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/replies`,
      request,
      options,
    );
  }

  addStaffNote(
    deskUuid: string,
    ticketUuid: string,
    request: AddSupportStaffNoteRequest,
    options?: RequestOptions,
  ): Promise<SupportStaffMessage> {
    return supportJson<SupportStaffMessage>(
      this.send,
      "POST",
      `${deskPath(deskUuid)}/staff/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/notes`,
      request,
      options,
    );
  }

  assignTicket(
    deskUuid: string,
    ticketUuid: string,
    request: AssignSupportTicketRequest,
    options?: RequestOptions,
  ): Promise<SupportStaffTicket> {
    return supportJson<SupportStaffTicket>(
      this.send,
      "PUT",
      `${deskPath(deskUuid)}/staff/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/assignee`,
      request,
      options,
    );
  }

  resolveStaffTicket(deskUuid: string, ticketUuid: string, options?: RequestOptions): Promise<SupportStaffTicket> {
    return supportJson<SupportStaffTicket>(
      this.send,
      "POST",
      `${deskPath(deskUuid)}/staff/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/resolve`,
      undefined,
      options,
    );
  }

  /** Opens a resolved ticket again, such as one resolved by mistake. */
  reopenStaffTicket(deskUuid: string, ticketUuid: string, options?: RequestOptions): Promise<SupportStaffTicket> {
    return supportJson<SupportStaffTicket>(
      this.send,
      "POST",
      `${deskPath(deskUuid)}/staff/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/reopen`,
      undefined,
      options,
    );
  }

  /** Sends a public reply after a few seconds. Until then `cancelScheduledReply` takes it back. */
  scheduleStaffReply(
    deskUuid: string,
    ticketUuid: string,
    request: ScheduleSupportStaffReplyRequest,
    options?: RequestOptions,
  ): Promise<SupportScheduledReply> {
    return supportJson<SupportScheduledReply>(
      this.send,
      "POST",
      `${deskPath(deskUuid)}/staff/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/scheduled-replies`,
      request,
      options,
    );
  }

  /** Takes back a reply that has not been sent and returns its words. */
  cancelScheduledReply(
    deskUuid: string,
    ticketUuid: string,
    scheduledReplyUuid: string,
    options?: RequestOptions,
  ): Promise<SupportScheduledReply> {
    return supportJson<SupportScheduledReply>(
      this.send,
      "DELETE",
      `${deskPath(deskUuid)}/staff/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/scheduled-replies/${encodeURIComponent(requireId(scheduledReplyUuid, "scheduledReplyUuid"))}`,
      undefined,
      options,
    );
  }

  saveDraft(
    deskUuid: string,
    ticketUuid: string,
    request: SaveSupportDraftRequest,
    options?: RequestOptions,
  ): Promise<SupportStaffDraft> {
    return supportJson<SupportStaffDraft>(
      this.send,
      "PUT",
      `${deskPath(deskUuid)}/staff/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/draft`,
      request,
      options,
    );
  }

  async deleteDraft(deskUuid: string, ticketUuid: string, kind?: string, options?: RequestOptions): Promise<void> {
    const qs = buildQuery({ kind });
    await supportVoid(
      this.send,
      "DELETE",
      `${deskPath(deskUuid)}/staff/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/draft${qs}`,
      undefined,
      options,
    );
  }

  listTags(deskUuid: string, options?: RequestOptions): Promise<ListSupportTagsResponse> {
    return supportJson(this.send, "GET", `${deskPath(deskUuid)}/tags`, undefined, options);
  }

  /** Renames a tag on every ticket that has it. */
  renameTag(
    deskUuid: string,
    tagUuid: string,
    request: RenameSupportTagRequest,
    options?: RequestOptions,
  ): Promise<SupportDeskTag> {
    return supportJson(this.send, "PATCH", tagPath(deskUuid, tagUuid), request, options);
  }

  /** Takes a tag off every ticket and removes it. */
  async deleteTag(deskUuid: string, tagUuid: string, options?: RequestOptions): Promise<void> {
    await supportVoid(this.send, "DELETE", tagPath(deskUuid, tagUuid), undefined, options);
  }

  changeTicketTags(
    deskUuid: string,
    ticketUuid: string,
    request: ChangeSupportTicketTagsRequest,
    options?: RequestOptions,
  ): Promise<SupportTicketTagsResponse> {
    return supportJson(this.send, "POST", `${staffTicketPath(deskUuid, ticketUuid)}/tags`, request, options);
  }

  listSavedReplies(deskUuid: string, options?: RequestOptions): Promise<ListSupportSavedRepliesResponse> {
    return supportJson(this.send, "GET", `${deskPath(deskUuid)}/saved-replies`, undefined, options);
  }

  createSavedReply(
    deskUuid: string,
    request: SupportSavedReplyRequest,
    options?: RequestOptions,
  ): Promise<SupportSavedReply> {
    return supportJson(this.send, "POST", `${deskPath(deskUuid)}/saved-replies`, request, options);
  }

  updateSavedReply(
    deskUuid: string,
    savedReplyUuid: string,
    request: SupportSavedReplyRequest,
    options?: RequestOptions,
  ): Promise<SupportSavedReply> {
    return supportJson(this.send, "PATCH", savedReplyPath(deskUuid, savedReplyUuid), request, options);
  }

  /** Removes a saved reply. Messages sent with it stay. */
  async deleteSavedReply(deskUuid: string, savedReplyUuid: string, options?: RequestOptions): Promise<void> {
    await supportVoid(this.send, "DELETE", savedReplyPath(deskUuid, savedReplyUuid), undefined, options);
  }

  /** Marks a ticket urgent or normal. The customer is not told. */
  setTicketPriority(
    deskUuid: string,
    ticketUuid: string,
    request: SetSupportTicketPriorityRequest,
    options?: RequestOptions,
  ): Promise<SupportStaffTicket> {
    return supportJson(this.send, "PUT", `${staffTicketPath(deskUuid, ticketUuid)}/priority`, request, options);
  }

  /** Takes a waiting ticket out of sight until a time, or until the customer writes. */
  snoozeTicket(
    deskUuid: string,
    ticketUuid: string,
    request: SnoozeSupportTicketRequest,
    options?: RequestOptions,
  ): Promise<SupportStaffTicket> {
    return supportJson(this.send, "PUT", `${staffTicketPath(deskUuid, ticketUuid)}/snooze`, request, options);
  }

  /** Brings a snoozed ticket back now. */
  wakeTicket(deskUuid: string, ticketUuid: string, options?: RequestOptions): Promise<SupportStaffTicket> {
    return supportJson(this.send, "DELETE", `${staffTicketPath(deskUuid, ticketUuid)}/snooze`, undefined, options);
  }

  /** Resolves this ticket and sends everything that arrives for it later to the ticket that is kept. */
  mergeTicket(
    deskUuid: string,
    ticketUuid: string,
    request: MergeSupportTicketRequest,
    options?: RequestOptions,
  ): Promise<SupportStaffTicket> {
    return supportJson(this.send, "POST", `${staffTicketPath(deskUuid, ticketUuid)}/merge`, request, options);
  }

  /** Undoes a merge. Messages that already reached the kept ticket stay there. */
  unmergeTicket(deskUuid: string, ticketUuid: string, options?: RequestOptions): Promise<SupportStaffTicket> {
    return supportJson(this.send, "POST", `${staffTicketPath(deskUuid, ticketUuid)}/unmerge`, undefined, options);
  }

  retryDelivery(deskUuid: string, deliveryUuid: string, options?: RequestOptions): Promise<SupportDelivery> {
    return supportJson<SupportDelivery>(
      this.send,
      "POST",
      `${deskPath(deskUuid)}/staff/deliveries/${encodeURIComponent(requireId(deliveryUuid, "deliveryUuid"))}/retry`,
      undefined,
      options,
    );
  }

  addStaffTicketLink(
    deskUuid: string,
    ticketUuid: string,
    request: CreateSupportTicketLinkRequest,
    options?: RequestOptions,
  ): Promise<SupportTicketLink> {
    return supportJson<SupportTicketLink>(
      this.send,
      "POST",
      `${deskPath(deskUuid)}/staff/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/links`,
      request,
      options,
    );
  }

  async deleteStaffTicketLink(
    deskUuid: string,
    ticketUuid: string,
    linkUuid: string,
    options?: RequestOptions,
  ): Promise<void> {
    await supportVoid(
      this.send,
      "DELETE",
      `${deskPath(deskUuid)}/staff/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/links/${encodeURIComponent(requireId(linkUuid, "linkUuid"))}`,
      undefined,
      options,
    );
  }

  moveTicketMailbox(
    deskUuid: string,
    ticketUuid: string,
    request: MoveSupportTicketMailboxRequest,
    options?: RequestOptions,
  ): Promise<SupportStaffTicket> {
    return supportJson<SupportStaffTicket>(
      this.send,
      "PUT",
      `${deskPath(deskUuid)}/staff/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/mailbox`,
      request,
      options,
    );
  }

  linkTicketAccount(
    deskUuid: string,
    ticketUuid: string,
    request: LinkSupportTicketAccountRequest,
    options?: RequestOptions,
  ): Promise<SupportStaffTicket> {
    return supportJson<SupportStaffTicket>(
      this.send,
      "PUT",
      `${deskPath(deskUuid)}/staff/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/account`,
      request,
      options,
    );
  }

  uploadStaffAttachment(
    deskUuid: string,
    filename: string,
    data: Uint8Array,
    options?: RequestOptions,
  ): Promise<SupportAttachment> {
    const name = requireId(filename, "filename");
    const { boundary, payload } = buildMultipartAttachment(undefined, name, data);
    return supportJson<SupportAttachment>(
      this.send,
      "POST",
      `${deskPath(deskUuid)}/staff/attachments`,
      payload,
      options,
      { "Content-Type": `multipart/form-data; boundary=${boundary}` },
    );
  }

  createStaffAttachmentLink(
    deskUuid: string,
    attachmentUuid: string,
    request: CreateSupportDownloadLinkInput,
    options?: RequestOptions,
  ): Promise<SupportDownloadLink> {
    return supportJson<SupportDownloadLink>(
      this.send,
      "POST",
      `${deskPath(deskUuid)}/staff/attachments/${encodeURIComponent(requireId(attachmentUuid, "attachmentUuid"))}/link`,
      request,
      options,
    );
  }

  searchRequesters(deskUuid: string, email?: string, options?: RequestOptions): Promise<ListSupportRequestersResponse> {
    const qs = buildQuery({ email });
    return supportJson<ListSupportRequestersResponse>(
      this.send,
      "GET",
      `${deskPath(deskUuid)}/staff/requesters${qs}`,
      undefined,
      options,
    );
  }

  anonymiseStaffRequester(
    deskUuid: string,
    requesterUuid: string,
    options?: RequestOptions,
  ): Promise<SupportRequester> {
    return supportJson<SupportRequester>(
      this.send,
      "POST",
      `${deskPath(deskUuid)}/staff/requesters/${encodeURIComponent(requireId(requesterUuid, "requesterUuid"))}/anonymise`,
      undefined,
      options,
    );
  }

  eraseStaffAccount(deskUuid: string, accountUuid: string, options?: RequestOptions): Promise<SupportErasureSummary> {
    return supportJson<SupportErasureSummary>(
      this.send,
      "DELETE",
      `${deskPath(deskUuid)}/staff/accounts/${encodeURIComponent(requireId(accountUuid, "accountUuid"))}`,
      undefined,
      options,
    );
  }

  async downloadAttachmentByToken(token: string, options?: RequestOptions): Promise<Uint8Array> {
    const response = await supportExchange(
      this.send,
      "GET",
      `/support/downloads/${encodeURIComponent(requireId(token, "token"))}`,
      undefined,
      options,
    );
    return new Uint8Array(await response.arrayBuffer());
  }

  createExport(deskUuid: string, options?: RequestOptions): Promise<SupportExport> {
    return supportJson<SupportExport>(this.send, "POST", `${deskPath(deskUuid)}/exports`, undefined, options);
  }

  getExport(deskUuid: string, exportUuid: string, options?: RequestOptions): Promise<SupportExport> {
    return supportJson<SupportExport>(this.send, "GET", exportPath(deskUuid, exportUuid), undefined, options);
  }

  /** Streams the zip archive of a ready desk export. Reading the body to its end checks it arrived whole. */
  async downloadExport(deskUuid: string, exportUuid: string, options?: RequestOptions): Promise<CustdDownloadStream> {
    const path = `${exportPath(deskUuid, exportUuid)}?download=true`;
    const response = await supportExchange(this.send, "GET", path, undefined, options, { Accept: "application/zip" });
    return responseDownloadStream(response, "support export download");
  }
}

function deskPath(deskUuid: string): string {
  return `/support/desks/${encodeURIComponent(requireId(deskUuid, "deskUuid"))}`;
}

function staffTicketPath(deskUuid: string, ticketUuid: string): string {
  return `${deskPath(deskUuid)}/staff/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}`;
}

function tagPath(deskUuid: string, tagUuid: string): string {
  return `${deskPath(deskUuid)}/tags/${encodeURIComponent(requireId(tagUuid, "tagUuid"))}`;
}

function savedReplyPath(deskUuid: string, savedReplyUuid: string): string {
  return `${deskPath(deskUuid)}/saved-replies/${encodeURIComponent(requireId(savedReplyUuid, "savedReplyUuid"))}`;
}

function exportPath(deskUuid: string, exportUuid: string): string {
  return `${deskPath(deskUuid)}/exports/${encodeURIComponent(requireId(exportUuid, "exportUuid"))}`;
}

function requireId(value: string, label: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`custd support: ${label} is required`);
  }
  return trimmed;
}

function buildQuery(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined) continue;
    const text = String(v).trim();
    if (!text) continue;
    search.set(k, text);
  }
  const encoded = search.toString();
  return encoded ? `?${encoded}` : "";
}

async function supportExchange(
  send: SupportResponseSender,
  method: string,
  path: string,
  body?: unknown,
  options?: RequestOptions,
  headers?: Record<string, string>,
): Promise<Response> {
  let response: Response;
  try {
    response = await send(method, path, body, options, headers);
  } catch (err) {
    throw new SupportError({
      status: null,
      code: SUPPORT_ERROR_CODES.UNAVAILABLE,
      detail: err instanceof Error ? err.message : "support service unavailable",
      cause: err,
    });
  }
  if (response.ok) {
    return response;
  }
  throw await toSupportError(response);
}

async function supportJson<T>(
  send: SupportResponseSender,
  method: string,
  path: string,
  body?: unknown,
  options?: RequestOptions,
  headers?: Record<string, string>,
): Promise<T> {
  const response = await supportExchange(send, method, path, body, options, headers);
  return (await response.json()) as T;
}

async function supportVoid(
  send: SupportResponseSender,
  method: string,
  path: string,
  body?: unknown,
  options?: RequestOptions,
  headers?: Record<string, string>,
): Promise<void> {
  await supportExchange(send, method, path, body, options, headers);
}

async function toSupportError(response: Response): Promise<SupportError> {
  const text = await response.text();
  const retryRaw = response.headers.get("Retry-After");
  const retryParsed = retryRaw ? Number.parseInt(retryRaw, 10) : Number.NaN;
  const retryAfterSeconds = Number.isFinite(retryParsed) && retryParsed > 0 ? retryParsed : undefined;

  let parsed: Record<string, unknown> | undefined;
  try {
    const obj: unknown = text.trim() ? JSON.parse(text) : undefined;
    if (obj && typeof obj === "object" && !Array.isArray(obj)) {
      parsed = obj as Record<string, unknown>;
    }
  } catch {
    parsed = undefined;
  }

  const code =
    typeof parsed?.code === "string" && parsed.code.trim()
      ? parsed.code.trim()
      : response.status >= 500
        ? SUPPORT_ERROR_CODES.UNAVAILABLE
        : "request_failed";
  const detail =
    typeof parsed?.detail === "string" && parsed.detail.trim()
      ? parsed.detail.trim()
      : typeof parsed?.title === "string" && parsed.title.trim()
        ? parsed.title.trim()
        : `HTTP ${response.status}`;
  const traceId = typeof parsed?.traceId === "string" ? parsed.traceId : "";
  const currentLastSequence = typeof parsed?.currentLastSequence === "number" ? parsed.currentLastSequence : undefined;
  const newerMessages = Array.isArray(parsed?.newerMessages)
    ? (parsed.newerMessages as SupportStaffMessage[])
    : undefined;

  return new SupportError({
    status: response.status,
    code,
    detail,
    traceId,
    retryAfterSeconds,
    problem: parsed as ProblemDetails | undefined,
    currentLastSequence,
    newerMessages,
  });
}

function buildMultipartAttachment(
  accountId: string | undefined,
  filename: string,
  data: Uint8Array,
): { boundary: string; payload: Uint8Array } {
  const boundary = `custd-support-${Date.now().toString(16)}`;
  const enc = new TextEncoder();
  const safeName = filename.replace(/["\r\n]/g, "_");
  const accountPart = accountId
    ? `--${boundary}\r\nContent-Disposition: form-data; name="accountId"\r\n\r\n${accountId}\r\n`
    : "";
  const head = enc.encode(
    accountPart +
      `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="file"; filename="${safeName}"\r\n` +
      `Content-Type: application/octet-stream\r\n\r\n`,
  );
  const tail = enc.encode(`\r\n--${boundary}--\r\n`);
  const payload = new Uint8Array(head.length + data.length + tail.length);
  payload.set(head, 0);
  payload.set(data, head.length);
  payload.set(tail, head.length + data.length);
  return { boundary, payload };
}

function decodeJwtPayload(raw: string): Record<string, unknown> {
  let trimmed = raw.trim();
  if (/^bearer\s+/i.test(trimmed)) {
    trimmed = trimmed.replace(/^bearer\s+/i, "").trim();
  }
  const parts = trimmed.split(".");
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new Error("custd support: sign-in token must be a compact JWT");
  }
  const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const jsonText = decodeBase64Utf8(padded);
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error("custd support: sign-in token payload must be valid JSON");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("custd support: sign-in token payload must be a JSON object");
  }
  return parsed as Record<string, unknown>;
}

function decodeBase64Utf8(b64: string): string {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function firstStringClaim(claims: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const val = claims[key];
    if (typeof val === "string" && val.trim()) {
      return val.trim();
    }
  }
  return "";
}

function firstBoolClaim(claims: Record<string, unknown>, keys: string[]): boolean {
  for (const key of keys) {
    const val = claims[key];
    if (typeof val === "boolean") {
      return val;
    }
  }
  return false;
}
