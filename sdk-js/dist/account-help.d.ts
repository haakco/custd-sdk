import { type ApiRequester, type RequestOptions } from "./request.js";
/** Optional status filter. */
export type AccountHelpTicketStatus = "waiting_on_support" | "waiting_on_requester" | "resolved" | "closed";
/** List tickets response. */
export type ListSupportTicketsResponse = {
    items: SupportPublicTicketSummary[];
    totalCount: number;
    nextCursor?: string;
};
/** Message. */
export type AccountHelpMessage = {
    messageUuid: string;
    ticketUuid: string;
    sequence: number;
    authorKind: string;
    authorName: string;
    sourceSlug: string;
    text: string;
    createdAt: string;
    authorExternalId?: string;
};
/** Open ticket request. */
export type OpenAccountHelpTicketRequest = {
    subject: string;
    text: string;
    links?: AccountHelpTicketLinkInput[];
};
/** Open ticket response. */
export type OpenSupportTicketResponse = {
    ticketUuid: string;
    number: number;
    statusSlug: string;
    subject: string;
    openedAt: string;
    lastSequence: number;
    messageUuid?: string;
};
/** Participant. */
export type SupportRequester = {
    requesterUuid: string;
    name: string;
    createdAt: string;
    email?: string;
    emailVerified?: boolean;
    userId?: string;
};
/** Reply request. */
export type ReplyAccountHelpTicketRequest = {
    text: string;
};
/** Set read request. */
export type MarkAccountHelpTicketReadRequest = {
    /** Omitted means 0. */
    lastReadSequence?: number;
};
/** Ticket detail response. */
export type AccountHelpTicketDetail = {
    ticket: SupportPublicTicketSummary;
    participants: SupportRequester[];
    links: AccountHelpTicketLink[];
    messages: AccountHelpMessage[];
};
/** Ticket link. */
export type AccountHelpTicketLink = {
    kind: string;
    id: string;
    url: string;
    createdAt?: string;
    label?: string;
    linkUuid?: string;
};
/** Ticket link input. */
export type AccountHelpTicketLinkInput = {
    kind: string;
    id: string;
    url: string;
    label?: string;
};
/** Ticket summary. */
export type SupportPublicTicketSummary = {
    ticketUuid: string;
    number: number;
    statusSlug: string;
    subject: string;
    accountId: string;
    lastSequence: number;
    unreadCount: number;
    openedAt: string;
    lastMessageAt: string;
    /** The ticket this one was merged into. Later messages go there. */
    mergedIntoTicketUuid?: string;
    resolvedAt?: string;
};
/** What `listAccountHelpTickets` asks for. */
export type ListAccountHelpTicketsQuery = {
    /** Optional status filter. */
    status?: AccountHelpTicketStatus;
    /** Maximum tickets to return (default 50). 1 to 100. */
    limit?: number;
    /** Pagination cursor from the previous page. */
    cursor?: string;
};
/** Support tickets a signed-in user opens and answers. */
export declare class AccountHelpClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** Open a Custd help ticket for the signed-in company. */
    openAccountHelpTicket(body: OpenAccountHelpTicketRequest, options?: RequestOptions): Promise<OpenSupportTicketResponse>;
    /** List the signed-in company's help tickets. */
    listAccountHelpTickets(query?: ListAccountHelpTicketsQuery, options?: RequestOptions): Promise<ListSupportTicketsResponse>;
    /**
     * Read one company help ticket and its public messages.
     * @param ticketUuid Help ticket UUID.
     */
    getAccountHelpTicket(ticketUuid: string, options?: RequestOptions): Promise<AccountHelpTicketDetail>;
    /**
     * Reply to a company help ticket.
     * @param ticketUuid Help ticket UUID.
     */
    replyAccountHelpTicket(ticketUuid: string, body: ReplyAccountHelpTicketRequest, options?: RequestOptions): Promise<AccountHelpMessage>;
    /**
     * Update the signed-in user's read marker on a help ticket.
     * @param ticketUuid Help ticket UUID.
     */
    markAccountHelpTicketRead(ticketUuid: string, body: MarkAccountHelpTicketReadRequest, options?: RequestOptions): Promise<void>;
    /**
     * Resolve a company help ticket.
     * @param ticketUuid Help ticket UUID.
     */
    resolveAccountHelpTicket(ticketUuid: string, options?: RequestOptions): Promise<SupportPublicTicketSummary>;
}
