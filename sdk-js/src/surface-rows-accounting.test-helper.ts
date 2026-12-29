import type { RowArea } from "./surface-conformance.test-helper.js";

const mapping = {
  delimiter: ",",
  columns: ["Date", "Amount"],
  hasHeader: true,
  day: { column: 0, format: "YYYY-MM-DD" },
  money: { style: "signed", decimalMark: ".", amount: 1 },
  text: {},
};
const invoice = {
  reference: "inv-1",
  number: "INV-1",
  clientName: "Example Client",
  currency: "ZAR",
  owed: "100.00",
  revision: 1,
};

export const accountingRows: RowArea = {
  rows: [
    {
      id: "accounting-api GET /api/v1/accounting/bank-lines",
      params: {},
      query: { state: "open", accountUuid: "account-1", after: "line-0", limit: "10" },
      call: (c) =>
        c.custd.accounting.listBankLines({ state: "open", accountUuid: "account-1", after: "line-0", limit: 10 }),
    },
    {
      id: "accounting-api GET /api/v1/accounting/bank-lines/{lineUuid}",
      params: { lineUuid: "line-1" },
      call: (c) => c.custd.accounting.getBankLine("line-1"),
    },
    {
      id: "accounting-api POST /api/v1/accounting/bank-lines/{lineUuid}/approve",
      params: { lineUuid: "line-1" },
      call: (c) =>
        c.custd.accounting.approveBankLine("line-1", {
          expectedRemaining: "100.00",
          matches: [{ invoiceUuid: "invoice-1", amount: "100.00", expectedOpen: "100.00" }],
        }),
    },
    {
      id: "accounting-api POST /api/v1/accounting/bank-lines/{lineUuid}/ignore",
      params: { lineUuid: "line-1" },
      call: (c) => c.custd.accounting.ignoreBankLine("line-1", { reason: "Interest" }),
    },
    {
      id: "accounting-api GET /api/v1/accounting/choices",
      params: {},
      call: (c) => c.custd.accounting.getAccountingChoices(),
    },
    {
      id: "accounting-api POST /api/v1/accounting/environments/{environmentUuid}/invoices",
      params: { environmentUuid: "env-1" },
      call: (c) => c.custd.accounting.sendReceivableInvoices("env-1", { sourceSystem: "billing", invoices: [invoice] }),
    },
    {
      id: "accounting-api GET /api/v1/accounting/environments/{environmentUuid}/matches",
      params: { environmentUuid: "env-1" },
      call: (c) => c.custd.accounting.collectReceivableMatches("env-1"),
    },
    {
      id: "accounting-api POST /api/v1/accounting/environments/{environmentUuid}/matches/{matchUuid}/result",
      params: { environmentUuid: "env-1", matchUuid: "match-1" },
      call: (c) =>
        c.custd.accounting.reportReceivableMatchResult("env-1", "match-1", {
          result: "recorded",
          paymentReference: "match-1",
          invoice: invoice,
        }),
    },
    {
      id: "accounting-api GET /api/v1/accounting/environments/{environmentUuid}/match-undos",
      params: { environmentUuid: "env-1" },
      call: (c) => c.custd.accounting.collectMatchUndos("env-1"),
    },
    {
      id: "accounting-api POST /api/v1/accounting/environments/{environmentUuid}/matches/{matchUuid}/undo-result",
      params: { environmentUuid: "env-1", matchUuid: "match-1" },
      call: (c) => c.custd.accounting.reportMatchUndo("env-1", "match-1", { result: "undone", invoice: invoice }),
    },
    {
      id: "accounting-api POST /api/v1/accounting/matches/{matchUuid}/undo",
      params: { matchUuid: "match-1" },
      call: (c) =>
        c.custd.accounting.undoReceivableMatch("match-1", {
          reason: "Wrong client",
          moveTo: { invoiceUuid: "invoice-2", expectedOpen: "100.00" },
        }),
    },
    {
      id: "accounting-api GET /api/v1/accounting/invoices",
      params: {},
      query: { search: "INV-1" },
      call: (c) => c.custd.accounting.listReceivableInvoices("INV-1"),
    },
    {
      id: "accounting-api GET /api/v1/accounting/legal-entities",
      params: {},
      call: (c) => c.custd.accounting.listLegalEntities(),
    },
    {
      id: "accounting-api POST /api/v1/accounting/legal-entities",
      params: {},
      call: (c) =>
        c.custd.accounting.addLegalEntity({
          name: "Example Company",
          countryCode: "ZA",
          homeCurrency: "ZAR",
          timeZone: "Africa/Johannesburg",
          financialYearStartMonth: 3,
        }),
    },
    {
      id: "accounting-api GET /api/v1/accounting/matches",
      params: {},
      query: { result: "waiting", limit: "10" },
      call: (c) => c.custd.accounting.listReceivableMatches({ result: "waiting", limit: 10 }),
    },
    {
      id: "accounting-api GET /api/v1/accounting/payment-accounts",
      params: {},
      call: (c) => c.custd.accounting.listPaymentAccounts(),
    },
    {
      id: "accounting-api POST /api/v1/accounting/payment-accounts",
      params: {},
      call: (c) =>
        c.custd.accounting.addPaymentAccount({ legalEntityUuid: "entity-1", name: "Main account", currency: "ZAR" }),
    },
    {
      id: "accounting-api POST /api/v1/accounting/payment-accounts/{accountUuid}/statements",
      params: { accountUuid: "account-1" },
      call: (c) => c.custd.accounting.uploadBankStatement("account-1", { content: "RGF0ZQ==" }),
    },
    {
      id: "accounting-api POST /api/v1/accounting/payment-accounts/{accountUuid}/statements/preview",
      params: { accountUuid: "account-1" },
      call: (c) => c.custd.accounting.previewBankStatement("account-1", { content: "RGF0ZQ==", mapping: mapping }),
    },
    {
      id: "accounting-api GET /api/v1/accounting/statement-layouts",
      params: {},
      call: (c) => c.custd.accounting.listStatementLayouts(),
    },
    {
      id: "accounting-api POST /api/v1/accounting/statement-layouts",
      params: {},
      call: (c) => c.custd.accounting.createStatementLayout({ name: "Example bank", mapping: mapping }),
    },
    {
      id: "accounting-api PUT /api/v1/accounting/statement-layouts/{layoutUuid}",
      params: { layoutUuid: "layout-1" },
      call: (c) => c.custd.accounting.updateStatementLayout("layout-1", { name: "Example bank", mapping: mapping }),
    },
    {
      id: "accounting-api DELETE /api/v1/accounting/statement-layouts/{layoutUuid}",
      params: { layoutUuid: "layout-1" },
      response: () => new Response(null, { status: 204 }),
      call: (c) => c.custd.accounting.deleteStatementLayout("layout-1"),
    },
    {
      id: "accounting-api GET /api/v1/accounting/statements",
      params: {},
      query: { limit: "10" },
      call: (c) => c.custd.accounting.listBankStatements(10),
    },
    {
      id: "accounting-api GET /api/v1/accounting/status",
      params: {},
      call: (c) => c.custd.accounting.getAccountingStatus(),
    },
  ],
  decoded: [],
};
