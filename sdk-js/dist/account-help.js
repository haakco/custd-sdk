const ticketsPath = "/account/help/tickets";
/**
 * The signed-in company member's help tickets with Custd itself. The server resolves the company
 * and user from the caller's token, and answers `help_unavailable` when its help desk is not set up.
 */
export class AccountHelpClient {
    constructor(request) {
        this.request = request;
    }
    listAccountHelpTickets(query = {}, options) {
        const params = new URLSearchParams();
        if (query.status)
            params.set("status", query.status);
        if (query.limit !== undefined)
            params.set("limit", String(query.limit));
        if (query.cursor)
            params.set("cursor", query.cursor);
        const encoded = params.toString();
        return this.request("GET", encoded ? `${ticketsPath}?${encoded}` : ticketsPath, undefined, options);
    }
    /** Opens a ticket. Pass `options.idempotencyKey` to make a retry safe. */
    openAccountHelpTicket(request, options) {
        return this.request("POST", ticketsPath, request, options);
    }
    getAccountHelpTicket(ticketUuid, options) {
        return this.request("GET", ticketPath(ticketUuid), undefined, options);
    }
    /** Adds a message. Pass `options.idempotencyKey` to make a retry safe. */
    replyAccountHelpTicket(ticketUuid, request, options) {
        return this.request("POST", `${ticketPath(ticketUuid)}/messages`, request, options);
    }
    resolveAccountHelpTicket(ticketUuid, options) {
        return this.request("POST", `${ticketPath(ticketUuid)}/resolve`, undefined, options);
    }
    /** Moves the signed-in user's read marker. */
    async markAccountHelpTicketRead(ticketUuid, request, options) {
        await this.request("PUT", `${ticketPath(ticketUuid)}/read`, request, options);
    }
}
function ticketPath(ticketUuid) {
    const ticket = ticketUuid.trim();
    if (!ticket)
        throw new Error("custd: account help ticket needs a ticket UUID");
    return `${ticketsPath}/${encodeURIComponent(ticket)}`;
}
