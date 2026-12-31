//! Surface conformance rows for bank receipts.

use custd_sdk::{
    AccountingChoices, AccountingStatus, AddLegalEntityRequest, AddPaymentAccountRequest,
    ApproveBankLineRequest, ApprovedMatch, BankLineDetail, BankLineList, BankLineState,
    BankStatement, BankStatementList, IgnoreBankLineRequest, LegalEntity, LegalEntityList,
    MoveMatchTarget, PaymentAccount, PaymentAccountList, PreviewBankStatementRequest,
    PreviewBankStatementResponse, ReceivableInvoiceList, ReceivableMatch, ReceivableMatchList,
    ReceivableMatchResult, ReportMatchUndoRequest, ReportReceivableMatchResultRequest,
    ReportedMatchResult, ReportedUndoResult, SaveStatementLayoutRequest,
    SendReceivableInvoicesRequest, SendReceivableInvoicesResponse, SentReceivableInvoice,
    StatementDayColumn, StatementLayout, StatementLayoutList, StatementMapping,
    StatementMoneyColumns, StatementTextColumns, UndoReceivableMatchRequest,
    UploadBankStatementRequest, WaitingMatchUndoList, WaitingReceivableMatchList,
};

use super::round_trip;
use crate::surface_conformance::{Row, bodiless, row};

pub fn rows() -> Vec<Row> {
    let mut rows = payment_rows();
    rows.extend(undo_rows());
    rows.extend(setup_rows());
    rows
}

fn payment_rows() -> Vec<Row> {
    vec![
        row(
            "accounting-api GET /api/v1/accounting/bank-lines",
            "/api/v1/accounting/bank-lines?state=open&accountUuid=account-1&after=line-0&limit=10",
            |c| {
                let _ = c.custd.list_bank_lines(
                    Some(BankLineState::Open),
                    Some("account-1"),
                    Some("line-0"),
                    Some(10),
                );
            },
            round_trip::<BankLineList>,
        ),
        row(
            "accounting-api GET /api/v1/accounting/bank-lines/{lineUuid}",
            "/api/v1/accounting/bank-lines/line-1",
            |c| {
                let _ = c.custd.get_bank_line("line-1");
            },
            round_trip::<BankLineDetail>,
        ),
        row(
            "accounting-api POST /api/v1/accounting/bank-lines/{lineUuid}/approve",
            "/api/v1/accounting/bank-lines/line-1/approve",
            |c| {
                let _ = c.custd.approve_bank_line(
                    "line-1",
                    &ApproveBankLineRequest {
                        expected_remaining: "100.00".to_owned(),
                        matches: vec![ApprovedMatch {
                            invoice_uuid: "invoice-1".to_owned(),
                            amount: "100.00".to_owned(),
                            expected_open: "100.00".to_owned(),
                            invoice_number: None,
                        }],
                    },
                );
            },
            round_trip::<BankLineDetail>,
        ),
        row(
            "accounting-api POST /api/v1/accounting/bank-lines/{lineUuid}/ignore",
            "/api/v1/accounting/bank-lines/line-1/ignore",
            |c| {
                let _ = c.custd.ignore_bank_line(
                    "line-1",
                    &IgnoreBankLineRequest {
                        reason: "Interest".to_owned(),
                    },
                );
            },
            round_trip::<BankLineDetail>,
        ),
        row(
            "accounting-api POST /api/v1/accounting/environments/{environmentUuid}/invoices",
            "/api/v1/accounting/environments/env-1/invoices",
            |c| {
                let _ = c.custd.send_receivable_invoices(
                    "env-1",
                    &SendReceivableInvoicesRequest {
                        source_system: "billing".to_owned(),
                        invoices: vec![invoice()],
                    },
                );
            },
            round_trip::<SendReceivableInvoicesResponse>,
        ),
        row(
            "accounting-api GET /api/v1/accounting/environments/{environmentUuid}/matches",
            "/api/v1/accounting/environments/env-1/matches",
            |c| {
                let _ = c.custd.collect_receivable_matches("env-1");
            },
            round_trip::<WaitingReceivableMatchList>,
        ),
        row(
            "accounting-api POST /api/v1/accounting/environments/{environmentUuid}/matches/{matchUuid}/result",
            "/api/v1/accounting/environments/env-1/matches/match-1/result",
            |c| {
                let _ = c.custd.report_receivable_match_result(
                    "env-1",
                    "match-1",
                    &ReportReceivableMatchResultRequest {
                        result: ReportedMatchResult::Recorded,
                        invoice: Some(invoice()),
                        payment_reference: Some("match-1".to_owned()),
                        reason: None,
                    },
                );
            },
            round_trip::<ReceivableMatch>,
        ),
        row(
            "accounting-api GET /api/v1/accounting/invoices",
            "/api/v1/accounting/invoices?search=INV-1",
            |c| {
                let _ = c.custd.list_receivable_invoices(Some("INV-1"));
            },
            round_trip::<ReceivableInvoiceList>,
        ),
        row(
            "accounting-api GET /api/v1/accounting/matches",
            "/api/v1/accounting/matches?result=waiting&limit=10",
            |c| {
                let _ = c
                    .custd
                    .list_receivable_matches(Some(ReceivableMatchResult::Waiting), Some(10));
            },
            round_trip::<ReceivableMatchList>,
        ),
        row(
            "accounting-api GET /api/v1/accounting/statements",
            "/api/v1/accounting/statements?limit=10",
            |c| {
                let _ = c.custd.list_bank_statements(Some(10));
            },
            round_trip::<BankStatementList>,
        ),
        row(
            "accounting-api GET /api/v1/accounting/status",
            "/api/v1/accounting/status",
            |c| {
                let _ = c.custd.get_accounting_status();
            },
            round_trip::<AccountingStatus>,
        ),
    ]
}

fn setup_rows() -> Vec<Row> {
    vec![
        row(
            "accounting-api GET /api/v1/accounting/choices",
            "/api/v1/accounting/choices",
            |c| {
                let _ = c.custd.get_accounting_choices();
            },
            round_trip::<AccountingChoices>,
        ),
        row(
            "accounting-api GET /api/v1/accounting/legal-entities",
            "/api/v1/accounting/legal-entities",
            |c| {
                let _ = c.custd.list_legal_entities();
            },
            round_trip::<LegalEntityList>,
        ),
        row(
            "accounting-api POST /api/v1/accounting/legal-entities",
            "/api/v1/accounting/legal-entities",
            |c| {
                let _ = c.custd.add_legal_entity(&AddLegalEntityRequest {
                    name: "Example Company".to_owned(),
                    country_code: "ZA".to_owned(),
                    home_currency: "ZAR".to_owned(),
                    time_zone: "Africa/Johannesburg".to_owned(),
                    financial_year_start_month: 3,
                });
            },
            round_trip::<LegalEntity>,
        ),
        row(
            "accounting-api GET /api/v1/accounting/payment-accounts",
            "/api/v1/accounting/payment-accounts",
            |c| {
                let _ = c.custd.list_payment_accounts();
            },
            round_trip::<PaymentAccountList>,
        ),
        row(
            "accounting-api POST /api/v1/accounting/payment-accounts",
            "/api/v1/accounting/payment-accounts",
            |c| {
                let _ = c.custd.add_payment_account(&AddPaymentAccountRequest {
                    legal_entity_uuid: "entity-1".to_owned(),
                    name: "Main account".to_owned(),
                    currency: "ZAR".to_owned(),
                });
            },
            round_trip::<PaymentAccount>,
        ),
        row(
            "accounting-api POST /api/v1/accounting/payment-accounts/{accountUuid}/statements",
            "/api/v1/accounting/payment-accounts/account-1/statements",
            |c| {
                let _ = c.custd.upload_bank_statement(
                    "account-1",
                    &UploadBankStatementRequest {
                        content: "RGF0ZQ==".to_owned(),
                        confirm_account: None,
                        layout_uuid: None,
                    },
                );
            },
            round_trip::<BankStatement>,
        ),
        row(
            "accounting-api POST /api/v1/accounting/payment-accounts/{accountUuid}/statements/preview",
            "/api/v1/accounting/payment-accounts/account-1/statements/preview",
            |c| {
                let _ = c.custd.preview_bank_statement(
                    "account-1",
                    &PreviewBankStatementRequest {
                        content: "RGF0ZQ==".to_owned(),
                        layout_uuid: None,
                        mapping: Some(mapping()),
                    },
                );
            },
            round_trip::<PreviewBankStatementResponse>,
        ),
        row(
            "accounting-api GET /api/v1/accounting/statement-layouts",
            "/api/v1/accounting/statement-layouts",
            |c| {
                let _ = c.custd.list_statement_layouts();
            },
            round_trip::<StatementLayoutList>,
        ),
        row(
            "accounting-api POST /api/v1/accounting/statement-layouts",
            "/api/v1/accounting/statement-layouts",
            |c| {
                let _ = c
                    .custd
                    .create_statement_layout(&SaveStatementLayoutRequest {
                        name: "Example bank".to_owned(),
                        mapping: mapping(),
                    });
            },
            round_trip::<StatementLayout>,
        ),
        row(
            "accounting-api PUT /api/v1/accounting/statement-layouts/{layoutUuid}",
            "/api/v1/accounting/statement-layouts/layout-1",
            |c| {
                let _ = c.custd.update_statement_layout(
                    "layout-1",
                    &SaveStatementLayoutRequest {
                        name: "Example bank".to_owned(),
                        mapping: mapping(),
                    },
                );
            },
            round_trip::<StatementLayout>,
        ),
        bodiless(
            "accounting-api DELETE /api/v1/accounting/statement-layouts/{layoutUuid}",
            "/api/v1/accounting/statement-layouts/layout-1",
            |c| {
                let _ = c.custd.delete_statement_layout("layout-1");
            },
        ),
    ]
}

fn undo_rows() -> Vec<Row> {
    vec![
        row(
            "accounting-api GET /api/v1/accounting/environments/{environmentUuid}/match-undos",
            "/api/v1/accounting/environments/env-1/match-undos",
            |c| {
                let _ = c.custd.collect_match_undos("env-1");
            },
            round_trip::<WaitingMatchUndoList>,
        ),
        row(
            "accounting-api POST /api/v1/accounting/environments/{environmentUuid}/matches/{matchUuid}/undo-result",
            "/api/v1/accounting/environments/env-1/matches/match-1/undo-result",
            |c| {
                let _ = c.custd.report_match_undo(
                    "env-1",
                    "match-1",
                    &ReportMatchUndoRequest {
                        result: ReportedUndoResult::Undone,
                        invoice: Some(invoice()),
                        reason: None,
                    },
                );
            },
            round_trip::<ReceivableMatch>,
        ),
        row(
            "accounting-api POST /api/v1/accounting/matches/{matchUuid}/undo",
            "/api/v1/accounting/matches/match-1/undo",
            |c| {
                let _ = c.custd.undo_receivable_match(
                    "match-1",
                    &UndoReceivableMatchRequest {
                        reason: "Wrong client".to_owned(),
                        move_to: Some(MoveMatchTarget {
                            invoice_uuid: "invoice-2".to_owned(),
                            expected_open: "100.00".to_owned(),
                        }),
                    },
                );
            },
            round_trip::<BankLineDetail>,
        ),
    ]
}

fn mapping() -> StatementMapping {
    StatementMapping {
        delimiter: ",".to_owned(),
        columns: vec!["Date".to_owned(), "Amount".to_owned()],
        has_header: true,
        day: StatementDayColumn {
            column: 0,
            format: "YYYY-MM-DD".to_owned(),
        },
        money: StatementMoneyColumns {
            style: "signed".to_owned(),
            decimal_mark: ".".to_owned(),
            amount: Some(1),
            direction: None,
            fee: None,
            in_word: None,
            money_in: None,
            money_out: None,
            out_word: None,
        },
        text: StatementTextColumns {
            account: None,
            description: None,
            extra_commas: None,
            reference: None,
        },
        skip_undated: None,
    }
}

fn invoice() -> SentReceivableInvoice {
    SentReceivableInvoice {
        reference: "inv-1".to_owned(),
        number: "INV-1".to_owned(),
        client_name: "Example Client".to_owned(),
        currency: "ZAR".to_owned(),
        owed: "100.00".to_owned(),
        revision: 1,
        due_on: None,
    }
}
