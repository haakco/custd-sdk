use custd_sdk::{
    AccountHelpTicketDetail, AccountHelpTicketQuery, AccountHelpTicketStatus,
    ListSupportTicketsResponse, MarkAccountHelpTicketReadRequest, OpenAccountHelpTicketRequest,
    OpenSupportTicketResponse, ReplyAccountHelpTicketRequest, SupportPublicMessage,
    SupportPublicTicketSummary,
};

use super::round_trip;
use crate::surface_conformance::{Row, bodiless, row};

pub fn rows() -> Vec<Row> {
    vec![
        row(
            "admin-api GET /api/v1/account/help/tickets",
            "/api/v1/account/help/tickets?status=waiting_on_requester&limit=7&cursor=c-1",
            |c| {
                drop(c.custd.list_account_help_tickets(&AccountHelpTicketQuery {
                    status: Some(AccountHelpTicketStatus::WaitingOnRequester),
                    limit: Some(7),
                    cursor: Some("c-1".to_owned()),
                }))
            },
            round_trip::<ListSupportTicketsResponse>,
        ),
        row(
            "admin-api POST /api/v1/account/help/tickets",
            "/api/v1/account/help/tickets",
            |c| {
                drop(
                    c.custd
                        .open_account_help_ticket(&OpenAccountHelpTicketRequest::default(), None),
                )
            },
            round_trip::<OpenSupportTicketResponse>,
        ),
        row(
            "admin-api GET /api/v1/account/help/tickets/{ticketUuid}",
            "/api/v1/account/help/tickets/t-1",
            |c| drop(c.custd.get_account_help_ticket("t-1")),
            round_trip::<AccountHelpTicketDetail>,
        ),
        row(
            "admin-api POST /api/v1/account/help/tickets/{ticketUuid}/messages",
            "/api/v1/account/help/tickets/t-1/messages",
            |c| {
                drop(c.custd.reply_account_help_ticket(
                    "t-1",
                    &ReplyAccountHelpTicketRequest::default(),
                    None,
                ))
            },
            round_trip::<SupportPublicMessage>,
        ),
        row(
            "admin-api POST /api/v1/account/help/tickets/{ticketUuid}/resolve",
            "/api/v1/account/help/tickets/t-1/resolve",
            |c| drop(c.custd.resolve_account_help_ticket("t-1")),
            round_trip::<SupportPublicTicketSummary>,
        ),
        bodiless(
            "admin-api PUT /api/v1/account/help/tickets/{ticketUuid}/read",
            "/api/v1/account/help/tickets/t-1/read",
            |c| {
                drop(c.custd.mark_account_help_ticket_read(
                    "t-1",
                    &MarkAccountHelpTicketReadRequest {
                        last_read_sequence: 3,
                    },
                ))
            },
        ),
    ]
}
