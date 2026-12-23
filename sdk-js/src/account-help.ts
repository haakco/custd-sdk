import type { RequestOptions } from "./index.js";
import type {
  ListSupportTicketsResponse,
  OpenSupportTicketResponse,
  SupportPublicMessage,
  SupportPublicTicketSummary,
  SupportRequester,
} from "./support.js";

type AccountHelpRequester = <T>(method: string, path: string, body?: unknown, options?: RequestOptions) => Promise<T>;

export type AccountHelpTicketStatus = "waiting_on_support" | "waiting_on_requester" | "resolved" | "closed";

/** `limit` is 1 to 100 and defaults to 50. Pass the previous page's `nextCursor` as `cursor`. */
export type ListAccountHelpTicketsQuery = { status?: AccountHelpTicketStatus; limit?: number; cursor?: string };

/** An https reference to attach to a new ticket. */
export type AccountHelpTicketLinkInput = { kind: string; id: string; label?: string; url: string };

export type OpenAccountHelpTicketRequest = { subject: string; text: string; links?: AccountHelpTicketLinkInput[] };

export type ReplyAccountHelpTicketRequest = { text: string };

export type MarkAccountHelpTicketReadRequest = { lastReadSequence: number };

export type AccountHelpTicketLink = AccountHelpTicketLinkInput & { linkUuid?: string; createdAt?: string };

export type AccountHelpMessage = Omit<SupportPublicMessage, "attachments">;

export type AccountHelpTicketDetail = {
  ticket: SupportPublicTicketSummary;
  participants: SupportRequester[];
  links: AccountHelpTicketLink[];
  messages: AccountHelpMessage[];
};

const ticketsPath = "/account/help/tickets";

/**
 * The signed-in company member's help tickets with Custd itself. The server resolves the company
 * and user from the caller's token, and answers `help_unavailable` when its help desk is not set up.
 */
export class AccountHelpClient {
  constructor(private readonly request: AccountHelpRequester) {}

  listAccountHelpTickets(
    query: ListAccountHelpTicketsQuery = {},
    options?: RequestOptions,
  ): Promise<ListSupportTicketsResponse> {
    const params = new URLSearchParams();
    if (query.status) params.set("status", query.status);
    if (query.limit !== undefined) params.set("limit", String(query.limit));
    if (query.cursor) params.set("cursor", query.cursor);
    const encoded = params.toString();
    return this.request("GET", encoded ? `${ticketsPath}?${encoded}` : ticketsPath, undefined, options);
  }

  /** Opens a ticket. Pass `options.idempotencyKey` to make a retry safe. */
  openAccountHelpTicket(
    request: OpenAccountHelpTicketRequest,
    options?: RequestOptions,
  ): Promise<OpenSupportTicketResponse> {
    return this.request("POST", ticketsPath, request, options);
  }

  getAccountHelpTicket(ticketUuid: string, options?: RequestOptions): Promise<AccountHelpTicketDetail> {
    return this.request("GET", ticketPath(ticketUuid), undefined, options);
  }

  /** Adds a message. Pass `options.idempotencyKey` to make a retry safe. */
  replyAccountHelpTicket(
    ticketUuid: string,
    request: ReplyAccountHelpTicketRequest,
    options?: RequestOptions,
  ): Promise<AccountHelpMessage> {
    return this.request("POST", `${ticketPath(ticketUuid)}/messages`, request, options);
  }

  resolveAccountHelpTicket(ticketUuid: string, options?: RequestOptions): Promise<SupportPublicTicketSummary> {
    return this.request("POST", `${ticketPath(ticketUuid)}/resolve`, undefined, options);
  }

  /** Moves the signed-in user's read marker. */
  async markAccountHelpTicketRead(
    ticketUuid: string,
    request: MarkAccountHelpTicketReadRequest,
    options?: RequestOptions,
  ): Promise<void> {
    await this.request<null>("PUT", `${ticketPath(ticketUuid)}/read`, request, options);
  }
}

function ticketPath(ticketUuid: string): string {
  const ticket = ticketUuid.trim();
  if (!ticket) throw new Error("custd: account help ticket needs a ticket UUID");
  return `${ticketsPath}/${encodeURIComponent(ticket)}`;
}
