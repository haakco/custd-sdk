import type { RowArea } from "./surface-conformance.test-helper.js";

const tickets = "/api/v1/account/help/tickets";
const params = { ticketUuid: "ticket-1" };

export const accountHelpRows: RowArea = {
  rows: [
    {
      id: `admin-api GET ${tickets}`,
      query: { status: "resolved", limit: "10", cursor: "cursor-1" },
      call: (c) => c.custd.accountHelp.listAccountHelpTickets({ status: "resolved", limit: 10, cursor: "cursor-1" }),
    },
    {
      id: `admin-api POST ${tickets}`,
      call: (c) => c.custd.accountHelp.openAccountHelpTicket({ subject: "Billing", text: "Please check." }),
    },
    {
      id: `admin-api GET ${tickets}/{ticketUuid}`,
      params,
      call: (c) => c.custd.accountHelp.getAccountHelpTicket("ticket-1"),
    },
    {
      id: `admin-api POST ${tickets}/{ticketUuid}/messages`,
      params,
      call: (c) => c.custd.accountHelp.replyAccountHelpTicket("ticket-1", { text: "Thanks." }),
    },
    {
      id: `admin-api POST ${tickets}/{ticketUuid}/resolve`,
      params,
      call: (c) => c.custd.accountHelp.resolveAccountHelpTicket("ticket-1"),
    },
    {
      id: `admin-api PUT ${tickets}/{ticketUuid}/read`,
      params,
      call: (c) => c.custd.accountHelp.markAccountHelpTicketRead("ticket-1", { lastReadSequence: 3 }),
    },
  ],
  decoded: [],
};
