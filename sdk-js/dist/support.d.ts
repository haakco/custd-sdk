import type { ListSupportTicketsResponse, OpenSupportTicketResponse, SupportPublicTicketSummary, SupportRequester } from "./account-help.js";
import { type CustdDownloadStream } from "./download-stream.js";
import type { ProblemDetails } from "./index.js";
import type { RequestOptions } from "./request.js";
/** Support API problem codes returned by support-api. */
export declare const SUPPORT_ERROR_CODES: {
    readonly NOT_ENABLED: "support_not_enabled";
    readonly NOT_FOUND: "not_found";
    readonly TICKET_CLOSED: "ticket_closed";
    readonly TICKET_CHANGED: "ticket_changed";
    readonly TOO_MANY_OPEN_TICKETS: "too_many_open_tickets";
    readonly TOO_MANY_MESSAGES: "too_many_messages";
    readonly KEY_REUSED: "key_reused";
    readonly FILE_TYPE_REFUSED: "file_type_refused";
    readonly FILE_TOO_LARGE: "file_too_large";
    readonly UNAVAILABLE: "unavailable";
};
export type SupportResponseSender = (method: string, path: string, body?: unknown, options?: RequestOptions, headers?: Record<string, string>) => Promise<Response>;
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
export type SupportOpenHeldMailResponse = {
    openedCount: number;
    tickets: SupportStaffTicket[];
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
export declare class SupportError extends Error {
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
    });
    /** True when support-api could not be reached or answered with 5xx / `unavailable`. */
    get unavailable(): boolean;
}
/** Returns true when err is a SupportError reporting an unavailable support service. */
export declare function isSupportUnavailableError(err: unknown): boolean;
/**
 * Decodes a verified Custd sign-in JWT into a Support account and acting user, refusing any
 * token whose environment claim is missing or does not match `expectedEnvironmentUuid`.
 */
export declare function supportActorFromSignInToken(token: string, expectedEnvironmentUuid: string): SupportActor;
/** Client-server Support Desk client scoped to a single project environment UUID. */
export declare class SupportEnvironmentClient {
    private readonly send;
    private readonly environmentUuid;
    constructor(send: SupportResponseSender, environmentUuid: string);
    private envPath;
    openTicket(request: OpenSupportTicketRequest, options?: RequestOptions): Promise<OpenSupportTicketResponse>;
    listTickets(query: ListSupportTicketsQuery, options?: RequestOptions): Promise<ListSupportTicketsResponse>;
    getTicket(ticketUuid: string, accountId: string, options?: RequestOptions & {
        userId?: string;
    }): Promise<SupportPublicTicketDetail>;
    listMessages(ticketUuid: string, accountId: string, options?: RequestOptions & {
        userId?: string;
    }): Promise<ListSupportMessagesResponse>;
    addMessage(ticketUuid: string, request: AddSupportMessageRequest, options?: RequestOptions): Promise<SupportPublicMessage>;
    resolveTicket(ticketUuid: string, request: ResolveSupportTicketRequest, options?: RequestOptions): Promise<SupportPublicTicketSummary>;
    markRead(ticketUuid: string, request: MarkSupportTicketReadRequest, options?: RequestOptions): Promise<void>;
    uploadAttachment(accountId: string, filename: string, data: Uint8Array, options?: RequestOptions): Promise<SupportAttachment>;
    createAttachmentLink(attachmentUuid: string, request: CreateSupportDownloadLinkInput, options?: RequestOptions): Promise<SupportDownloadLink>;
    exportAccount(accountId: string, options?: RequestOptions): Promise<Uint8Array>;
    eraseAccount(accountId: string, options?: RequestOptions): Promise<SupportErasureSummary>;
    anonymiseRequester(requesterId: string, options?: RequestOptions): Promise<SupportRequester>;
}
/** Staff and administrator Support Desk client, plus factory for environment-scoped clients. */
export declare class SupportClient {
    private readonly send;
    constructor(send: SupportResponseSender);
    /** Returns a client-server Support client keyed to one project environment UUID. */
    environment(environmentUuid: string): SupportEnvironmentClient;
    listDesks(options?: RequestOptions): Promise<ListSupportDesksResponse>;
    createDesk(request: CreateSupportDeskRequest, options?: RequestOptions): Promise<CreateSupportDeskResponse>;
    listQueue(query?: ListSupportQueueQuery, options?: RequestOptions): Promise<ListSupportQueueResponse>;
    /** Everyone in the company a ticket can be assigned to. */
    listStaff(options?: RequestOptions): Promise<ListSupportStaffResponse>;
    getQueueSummary(options?: RequestOptions): Promise<SupportQueueSummary>;
    /** A short-lived grant for `watchChannel`, to hear when the company's tickets change. */
    createQueueLiveGrant(options?: RequestOptions): Promise<SupportQueueLiveGrant>;
    getDeskSettings(deskUuid: string, options?: RequestOptions): Promise<SupportDeskSettings>;
    updateDeskSettings(deskUuid: string, request: UpdateSupportDeskSettingsInput, options?: RequestOptions): Promise<SupportDeskSettings>;
    getDeskStatus(deskUuid: string, options?: RequestOptions): Promise<SupportDeskStatus>;
    /** Lists who can get emails about new and unassigned tickets, and whether each person does. */
    listTicketEmailStaff(options?: RequestOptions): Promise<SupportTicketEmailStaff>;
    /** Turns emails about new and unassigned tickets on or off for one person. */
    setTicketEmailStaff(userUuid: string, enabled: boolean, options?: RequestOptions): Promise<SupportTicketEmailStaff>;
    listMailboxes(deskUuid: string, options?: RequestOptions): Promise<ListSupportMailboxesResponse>;
    createMailbox(deskUuid: string, request: CreateSupportMailboxRequest, options?: RequestOptions): Promise<SupportMailbox>;
    updateMailbox(deskUuid: string, mailboxUuid: string, request: UpdateSupportMailboxRequest, options?: RequestOptions): Promise<SupportMailbox>;
    listDeskEnvironments(deskUuid: string, options?: RequestOptions): Promise<ListSupportEnvironmentsResponse>;
    connectDeskEnvironment(deskUuid: string, environmentUuid: string, request?: ConnectSupportEnvironmentRequest, options?: RequestOptions): Promise<SupportDeskEnvironment>;
    disconnectDeskEnvironment(deskUuid: string, environmentUuid: string, options?: RequestOptions): Promise<void>;
    addMailboxSource(deskUuid: string, mailboxUuid: string, request?: AddSupportMailboxSourceRequest, options?: RequestOptions): Promise<SupportMailboxSource>;
    deleteMailboxSource(deskUuid: string, sourceUuid: string, options?: RequestOptions): Promise<void>;
    testMailboxSource(deskUuid: string, sourceUuid: string, request: TestSupportMailboxSourceRequest, options?: RequestOptions): Promise<SupportSourceTestResponse>;
    openHeldMailboxMail(deskUuid: string, sourceUuid: string, options?: RequestOptions): Promise<SupportOpenHeldMailResponse>;
    openStaffTicket(deskUuid: string, request: OpenSupportStaffTicketRequest, options?: RequestOptions): Promise<OpenSupportTicketResponse>;
    getStaffTicket(deskUuid: string, ticketUuid: string, options?: RequestOptions): Promise<SupportStaffTicketDetail>;
    replyStaffTicket(deskUuid: string, ticketUuid: string, request: ReplySupportStaffTicketRequest, options?: RequestOptions): Promise<SupportStaffMessage>;
    addStaffNote(deskUuid: string, ticketUuid: string, request: AddSupportStaffNoteRequest, options?: RequestOptions): Promise<SupportStaffMessage>;
    assignTicket(deskUuid: string, ticketUuid: string, request: AssignSupportTicketRequest, options?: RequestOptions): Promise<SupportStaffTicket>;
    resolveStaffTicket(deskUuid: string, ticketUuid: string, options?: RequestOptions): Promise<SupportStaffTicket>;
    /** Opens a resolved ticket again, such as one resolved by mistake. */
    reopenStaffTicket(deskUuid: string, ticketUuid: string, options?: RequestOptions): Promise<SupportStaffTicket>;
    /** Sends a public reply after a few seconds. Until then `cancelScheduledReply` takes it back. */
    scheduleStaffReply(deskUuid: string, ticketUuid: string, request: ScheduleSupportStaffReplyRequest, options?: RequestOptions): Promise<SupportScheduledReply>;
    /** Takes back a reply that has not been sent and returns its words. */
    cancelScheduledReply(deskUuid: string, ticketUuid: string, scheduledReplyUuid: string, options?: RequestOptions): Promise<SupportScheduledReply>;
    saveDraft(deskUuid: string, ticketUuid: string, request: SaveSupportDraftRequest, options?: RequestOptions): Promise<SupportStaffDraft>;
    deleteDraft(deskUuid: string, ticketUuid: string, kind?: string, options?: RequestOptions): Promise<void>;
    retryDelivery(deskUuid: string, deliveryUuid: string, options?: RequestOptions): Promise<SupportDelivery>;
    addStaffTicketLink(deskUuid: string, ticketUuid: string, request: CreateSupportTicketLinkRequest, options?: RequestOptions): Promise<SupportTicketLink>;
    deleteStaffTicketLink(deskUuid: string, ticketUuid: string, linkUuid: string, options?: RequestOptions): Promise<void>;
    moveTicketMailbox(deskUuid: string, ticketUuid: string, request: MoveSupportTicketMailboxRequest, options?: RequestOptions): Promise<SupportStaffTicket>;
    linkTicketAccount(deskUuid: string, ticketUuid: string, request: LinkSupportTicketAccountRequest, options?: RequestOptions): Promise<SupportStaffTicket>;
    uploadStaffAttachment(deskUuid: string, filename: string, data: Uint8Array, options?: RequestOptions): Promise<SupportAttachment>;
    createStaffAttachmentLink(deskUuid: string, attachmentUuid: string, request: CreateSupportDownloadLinkInput, options?: RequestOptions): Promise<SupportDownloadLink>;
    searchRequesters(deskUuid: string, email?: string, options?: RequestOptions): Promise<ListSupportRequestersResponse>;
    anonymiseStaffRequester(deskUuid: string, requesterUuid: string, options?: RequestOptions): Promise<SupportRequester>;
    eraseStaffAccount(deskUuid: string, accountUuid: string, options?: RequestOptions): Promise<SupportErasureSummary>;
    downloadAttachmentByToken(token: string, options?: RequestOptions): Promise<Uint8Array>;
    createExport(deskUuid: string, options?: RequestOptions): Promise<SupportExport>;
    getExport(deskUuid: string, exportUuid: string, options?: RequestOptions): Promise<SupportExport>;
    /** Streams the zip archive of a ready desk export. Reading the body to its end checks it arrived whole. */
    downloadExport(deskUuid: string, exportUuid: string, options?: RequestOptions): Promise<CustdDownloadStream>;
}
