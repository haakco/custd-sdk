import type { RequestOptions } from "./index.js";
import type { ListSupportTicketsResponse, OpenSupportTicketResponse, SupportPublicMessage, SupportPublicTicketSummary, SupportRequester } from "./support.js";
type AccountHelpRequester = <T>(method: string, path: string, body?: unknown, options?: RequestOptions) => Promise<T>;
export type AccountHelpTicketStatus = "waiting_on_support" | "waiting_on_requester" | "resolved" | "closed";
/** `limit` is 1 to 100 and defaults to 50. Pass the previous page's `nextCursor` as `cursor`. */
export type ListAccountHelpTicketsQuery = {
    status?: AccountHelpTicketStatus;
    limit?: number;
    cursor?: string;
};
/** An https reference to attach to a new ticket. */
export type AccountHelpTicketLinkInput = {
    kind: string;
    id: string;
    label?: string;
    url: string;
};
export type OpenAccountHelpTicketRequest = {
    subject: string;
    text: string;
    links?: AccountHelpTicketLinkInput[];
};
export type ReplyAccountHelpTicketRequest = {
    text: string;
};
export type MarkAccountHelpTicketReadRequest = {
    lastReadSequence: number;
};
export type AccountHelpTicketLink = AccountHelpTicketLinkInput & {
    linkUuid?: string;
    createdAt?: string;
};
export type AccountHelpMessage = Omit<SupportPublicMessage, "attachments">;
export type AccountHelpTicketDetail = {
    ticket: SupportPublicTicketSummary;
    participants: SupportRequester[];
    links: AccountHelpTicketLink[];
    messages: AccountHelpMessage[];
};
/**
 * The signed-in company member's help tickets with Custd itself. The server resolves the company
 * and user from the caller's token, and answers `help_unavailable` when its help desk is not set up.
 */
export declare class AccountHelpClient {
    private readonly request;
    constructor(request: AccountHelpRequester);
    listAccountHelpTickets(query?: ListAccountHelpTicketsQuery, options?: RequestOptions): Promise<ListSupportTicketsResponse>;
    /** Opens a ticket. Pass `options.idempotencyKey` to make a retry safe. */
    openAccountHelpTicket(request: OpenAccountHelpTicketRequest, options?: RequestOptions): Promise<OpenSupportTicketResponse>;
    getAccountHelpTicket(ticketUuid: string, options?: RequestOptions): Promise<AccountHelpTicketDetail>;
    /** Adds a message. Pass `options.idempotencyKey` to make a retry safe. */
    replyAccountHelpTicket(ticketUuid: string, request: ReplyAccountHelpTicketRequest, options?: RequestOptions): Promise<AccountHelpMessage>;
    resolveAccountHelpTicket(ticketUuid: string, options?: RequestOptions): Promise<SupportPublicTicketSummary>;
    /** Moves the signed-in user's read marker. */
    markAccountHelpTicketRead(ticketUuid: string, request: MarkAccountHelpTicketReadRequest, options?: RequestOptions): Promise<void>;
}
export {};
