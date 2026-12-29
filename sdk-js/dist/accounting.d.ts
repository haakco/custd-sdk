import { type ApiRequester, type RequestOptions } from "./request.js";
/** Accounting choice. */
export type AccountingChoice = {
    code: string;
    name: string;
};
/** Accounting choices. */
export type AccountingChoices = {
    countries: AccountingChoice[];
    currencies: AccountingCurrency[];
    /** Date formats a CSV mapping can use. */
    dateFormats: string[];
};
/** Accounting currency. */
export type AccountingCurrency = {
    code: string;
    name: string;
    decimalPlaces: number;
};
/** Accounting status. */
export type AccountingStatus = {
    /** Payments a person should look at. */
    openPayments: number;
    /** Approved and not recorded yet. */
    waitingPayments: number;
    sources: ReceivableSource[];
    lastStatement?: BankStatement;
    oldestWaitingAt?: string;
};
/** Add legal entity request. */
export type AddLegalEntityRequest = {
    /** Registered name. At most 200 characters. */
    name: string;
    /** ISO 3166-1 two-letter code, such as ZA. */
    countryCode: string;
    /** ISO 4217 code, such as ZAR. */
    homeCurrency: string;
    /** Time zone name, such as Africa/Johannesburg. */
    timeZone: string;
    /** 1 to 12. */
    financialYearStartMonth: number;
};
/** Add payment account request. */
export type AddPaymentAccountRequest = {
    legalEntityUuid: string;
    /** A name people recognise. Not the account number. At most 200 characters. */
    name: string;
    /** ISO 4217 code of the account. */
    currency: string;
};
/** Approve bank line request. */
export type ApproveBankLineRequest = {
    /** What was left of the payment when the person looked. */
    expectedRemaining: string;
    /** 1 to 50 items. */
    matches: ApprovedMatch[];
};
/** Approved match. */
export type ApprovedMatch = {
    invoiceUuid: string;
    /** Exact decimal, such as 650.00. */
    amount: string;
    /** What was open on the invoice when the person looked. */
    expectedOpen: string;
    /** For display. Custd uses invoiceUuid. */
    invoiceNumber?: string;
};
/** Bank line. */
export type BankLine = {
    lineUuid: string;
    /** waiting: approved, not recorded yet. */
    state: BankLineState;
    accountUuid: string;
    accountName: string;
    payment: BankPayment;
    /** Approvals so far, with refused and undone ones. */
    matchCount: number;
    ignoreReason?: string;
    /** Set on open payments. */
    suggestion?: MatchSuggestion;
};
/** Bank line detail. */
export type BankLineDetail = {
    matches: ReceivableMatch[];
    lineUuid: string;
    /** waiting: approved, not recorded yet. */
    state: BankLineState;
    accountUuid: string;
    accountName: string;
    payment: BankPayment;
    /** Approvals so far, with refused and undone ones. */
    matchCount: number;
    ignoreReason?: string;
    /** Set on open payments. */
    suggestion?: MatchSuggestion;
};
/** waiting: approved, not recorded yet. */
export type BankLineState = "open" | "waiting" | "done" | "ignored";
/** Bank line list. */
export type BankLineList = {
    bankLines: BankLine[];
    /** Send as after to get the next page. */
    next?: string;
};
/** Bank payment. */
export type BankPayment = {
    postedOn: string;
    /** What arrived. */
    amount: string;
    /** What no invoice has taken yet. */
    remaining: string;
    /** The bank charged this separately. It is not part of the amount. */
    bankFee: string;
    currency: string;
    reference: string;
    description: string;
};
/** Bank statement. */
export type BankStatement = {
    statementUuid: string;
    uploadedAt: string;
    accountUuid: string;
    accountName: string;
    status: BankStatementStatus;
    format: BankStatementFormat;
    rowsRead: number;
    /** New payments. */
    rowsAdded: number;
    /** Payments an earlier upload already added. */
    rowsKnown: number;
    /** Rows that were not money in. They are never stored. */
    rowsDropped: number;
    failureCode?: string;
    /** The line of the file that was refused. */
    failureRow?: number;
    firstOn?: string;
    lastOn?: string;
};
/** Bank statement format. */
export type BankStatementFormat = "fnb_ofx" | "fnb_csv" | "mapped_csv";
/** Bank statement list. */
export type BankStatementList = {
    statements: BankStatement[];
};
/** Bank statement preview. */
export type BankStatementPreview = {
    /** The first payments, to check that dates and amounts read right. */
    payments: BankStatementPreviewPayment[];
    format: BankStatementFormat;
    rowsRead: number;
    /** New payments. */
    rowsAdded: number;
    /** Payments an earlier upload already added. */
    rowsKnown: number;
    /** Rows that were not money in. They are never stored. */
    rowsDropped: number;
    /** What the person must confirm before uploading. */
    accountQuestion?: string;
    firstOn?: string;
    lastOn?: string;
};
/** Bank statement preview payment. */
export type BankStatementPreviewPayment = {
    postedOn: string;
    amount: string;
    currency: string;
    reference: string;
    description: string;
};
/** Bank statement status. */
export type BankStatementStatus = "succeeded" | "failed";
/** Day column. */
export type StatementDayColumn = {
    /** Column number. The first is 0. */
    column: number;
    format: string;
};
/** Ignore bank line request. */
export type IgnoreBankLineRequest = {
    /** The payment's text is deleted. Do not repeat private details here. 1 to 500 characters. */
    reason: string;
};
/** Layout. */
export type StatementMapping = {
    /** What separates the columns: a comma, semicolon, tab or bar. */
    delimiter: string;
    /** Header names in order. They recognise the next file. */
    columns: string[];
    /** Whether the first row names the columns. */
    hasHeader: boolean;
    day: StatementDayColumn;
    money: StatementMoneyColumns;
    text: StatementTextColumns;
    /** Pass over rows without a date, such as a total. */
    skipUndated?: boolean;
};
/** Legal entity. */
export type LegalEntity = {
    legalEntityUuid: string;
    /** Registered name. At most 200 characters. */
    name: string;
    /** ISO 3166-1 two-letter code, such as ZA. */
    countryCode: string;
    /** ISO 4217 code, such as ZAR. */
    homeCurrency: string;
    /** Time zone name, such as Africa/Johannesburg. */
    timeZone: string;
    /** 1 to 12. */
    financialYearStartMonth: number;
};
/** Legal entity list. */
export type LegalEntityList = {
    legalEntities: LegalEntity[];
};
/** List receivable matches result. */
export type ReceivableMatchResult = "waiting" | "recorded" | "already_recorded" | "refused";
/** Match suggestion. */
export type MatchSuggestion = {
    kind: MatchSuggestionKind;
    message: string;
    matches: ApprovedMatch[];
    /** Invoices the payment's text names. */
    invoices: ReceivableInvoice[];
    /** Stays unused after an overpayment. */
    leftOver?: string;
    /** Stays owed after a part payment. */
    leftOwed?: string;
};
/** Match suggestion kind. */
export type MatchSuggestionKind = "ready" | "split" | "part_payment" | "overpayment" | "not_matched" | "already_recorded" | "other_currency" | "needs_person";
/** Match undo. */
export type MatchUndo = {
    /** waiting: the payment stays there until the app answers. */
    state: MatchUndoState;
    reason: string;
    requestedBy: string;
    requestedAt: string;
    /** Why the app refused, or why the money could not move. */
    answer?: string;
    answeredAt?: string;
    /** The invoice that gets the money instead. */
    moveTo?: MatchedInvoice;
};
/** waiting: the payment stays there until the app answers. */
export type MatchUndoState = "waiting" | "undone" | "refused";
/** Matched invoice. */
export type MatchedInvoice = {
    invoiceUuid: string;
    invoiceNumber: string;
    clientName: string;
};
/** Money columns. */
export type StatementMoneyColumns = {
    style: string;
    decimalMark: string;
    amount?: number;
    direction?: number;
    /** A bank fee the file states apart from the amount. */
    fee?: number;
    inWord?: string;
    moneyIn?: number;
    moneyOut?: number;
    outWord?: string;
};
/** Move match target. */
export type MoveMatchTarget = {
    invoiceUuid: string;
    /** What was open on the invoice when the person looked. */
    expectedOpen: string;
};
/** Payment account. */
export type PaymentAccount = {
    accountUuid: string;
    name: string;
    legalEntityUuid: string;
    legalEntityName: string;
    currency: string;
    /** Whether a first statement tied this account to its bank account. */
    confirmed: boolean;
};
/** Payment account list. */
export type PaymentAccountList = {
    paymentAccounts: PaymentAccount[];
};
/** Preview bank statement request. */
export type PreviewBankStatementRequest = {
    /** The OFX or CSV file, base64 encoded. At most 5 MB. */
    content: string;
    /** Saved CSV mapping to use. */
    layoutUuid?: string;
    /** A CSV mapping to try before saving it. */
    mapping?: StatementMapping;
};
/** Preview bank statement response. */
export type PreviewBankStatementResponse = {
    /** Set when Custd does not know this CSV yet. */
    mapping?: StatementMappingOffer;
    result?: BankStatementPreview;
};
/** Receivable invoice. */
export type ReceivableInvoice = {
    invoiceUuid: string;
    number: string;
    clientName: string;
    sourceSystem: string;
    currency: string;
    /** What its source says is owed. */
    owed: string;
    /** What is owed less matches that wait to be recorded. */
    open: string;
    dueOn?: string;
};
/** Receivable invoice list. */
export type ReceivableInvoiceList = {
    invoices: ReceivableInvoice[];
};
/** Receivable match. */
export type ReceivableMatch = {
    matchUuid: string;
    lineUuid: string;
    amount: string;
    currency: string;
    postedOn: string;
    approvedBy: string;
    approvedAt: string;
    invoiceUuid: string;
    invoiceNumber: string;
    clientName: string;
    result: ReceivableMatchResult;
    paymentReference?: string;
    reason?: string;
    reportedAt?: string;
    /** The latest request to undo this match. */
    undo?: MatchUndo;
};
/** Receivable match list. */
export type ReceivableMatchList = {
    matches: ReceivableMatch[];
};
/** Receivable source. */
export type ReceivableSource = {
    environmentUuid: string;
    sourceSystem: string;
    /** When it last asked for approved matches. */
    lastCollectedAt?: string;
    lastSentAt?: string;
};
/** Report match undo request. */
export type ReportMatchUndoRequest = {
    /** undone also when the payment was never recorded. */
    result: ReportedUndoResult;
    /** The invoice as it is now, so it can be matched again at once. */
    invoice?: SentReceivableInvoice;
    /** Needed when refused. A person reads it. At most 500 characters. */
    reason?: string;
};
/** undone also when the payment was never recorded. */
export type ReportedUndoResult = "undone" | "refused";
/** Report receivable match result request. */
export type ReportReceivableMatchResultRequest = {
    result: ReportedMatchResult;
    /** The invoice as it is now. Needed when recorded. */
    invoice?: SentReceivableInvoice;
    /** Needed when recorded. At most 200 characters. */
    paymentReference?: string;
    /** Needed when refused. A person reads it. At most 500 characters. */
    reason?: string;
};
/** Report receivable match result request result. */
export type ReportedMatchResult = "recorded" | "already_recorded" | "refused";
/** Save statement layout request. */
export type SaveStatementLayoutRequest = {
    /** A name for this kind of file, such as the bank's. At most 200 characters. */
    name: string;
    mapping: StatementMapping;
};
/** Send receivable invoices request. */
export type SendReceivableInvoicesRequest = {
    /** The system that owns the invoices. At most 64 characters. */
    sourceSystem: string;
    /** 1 to 500 items. */
    invoices: SentReceivableInvoice[];
};
/** Send receivable invoices response. */
export type SendReceivableInvoicesResponse = {
    received: number;
};
/** Sent receivable invoice. */
export type SentReceivableInvoice = {
    /** The source's own ID of the invoice. At most 200 characters. */
    reference: string;
    /** The number clients put on their payment. At most 64 characters. */
    number: string;
    /** At most 300 characters. */
    clientName: string;
    /** ISO 4217 code. */
    currency: string;
    /** Exact decimal, such as 650.00. Send 0.00 when it is paid or cancelled. */
    owed: string;
    /** Grows with each change, such as a time in microseconds. A lower one is ignored. At least 1. */
    revision: number;
    dueOn?: string;
};
/** Statement layout. */
export type StatementLayout = {
    layoutUuid: string;
    name: string;
    version: number;
    mapping: StatementMapping;
};
/** Statement layout list. */
export type StatementLayoutList = {
    layouts: StatementLayout[];
};
/** Statement mapping offer. */
export type StatementMappingOffer = {
    guess: StatementMapping;
    /** The first rows of the file. */
    samples: StatementSample[];
    /** Formats every date in the file fits. With more than one, a person must choose. */
    dateFormats: string[];
};
/** Statement sample. */
export type StatementSample = {
    /** One cell for each column. */
    cells: string[];
};
/** Text columns. */
export type StatementTextColumns = {
    account?: number;
    description?: number;
    /** The one text column that may hold separators without quotes. */
    extraCommas?: number;
    reference?: number;
};
/** Undo receivable match request. */
export type UndoReceivableMatchRequest = {
    /** Why it is wrong. The app that made the invoice sees this. 1 to 500 characters. */
    reason: string;
    /** Leave out to decide later. The payment then needs an invoice again. */
    moveTo?: MoveMatchTarget;
};
/** Upload bank statement request. */
export type UploadBankStatementRequest = {
    /** The OFX or CSV file, base64 encoded. At most 5 MB. It is never kept. */
    content: string;
    /** The person checked that the file belongs to this bank account. */
    confirmAccount?: boolean;
    /** Saved CSV mapping. Without it Custd recognises the file by its columns. */
    layoutUuid?: string;
};
/** Waiting match undo. */
export type WaitingMatchUndo = {
    /** The payment reference it was recorded with. */
    matchUuid: string;
    /** The source's own ID of the invoice. */
    invoiceReference: string;
    invoiceNumber: string;
    amount: string;
    currency: string;
    reason: string;
};
/** Waiting match undo list. */
export type WaitingMatchUndoList = {
    undos: WaitingMatchUndo[];
};
/** Waiting receivable match. */
export type WaitingReceivableMatch = {
    /** Use this as the payment reference, so a repeat records nothing twice. */
    matchUuid: string;
    /** The source's own ID of the invoice. */
    invoiceReference: string;
    invoiceNumber: string;
    amount: string;
    currency: string;
    /** The day the bank received the money. */
    postedOn: string;
};
/** Waiting receivable match list. */
export type WaitingReceivableMatchList = {
    matches: WaitingReceivableMatch[];
};
/** What `listBankLines` asks for. */
export type ListBankLinesQuery = {
    state?: BankLineState;
    accountUuid?: string;
    /** The next value of the page before. */
    after?: string;
    /** How many to return. 50 when left out, 100 at most. */
    limit?: number;
};
/** What `listReceivableMatches` asks for. */
export type ListReceivableMatchesQuery = {
    result?: ReceivableMatchResult;
    /** How many to return. 50 when left out, 100 at most. */
    limit?: number;
};
/** Bank statements, the payments in them, and the invoices they settle. */
export declare class AccountingClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** List payments into bank accounts. */
    listBankLines(query?: ListBankLinesQuery, options?: RequestOptions): Promise<BankLineList>;
    /** Show one payment and its matches. */
    getBankLine(lineUuid: string, options?: RequestOptions): Promise<BankLineDetail>;
    /** Approve which invoices a payment settles. */
    approveBankLine(lineUuid: string, body: ApproveBankLineRequest, options?: RequestOptions): Promise<BankLineDetail>;
    /** Ignore a payment that settles no invoice. */
    ignoreBankLine(lineUuid: string, body: IgnoreBankLineRequest, options?: RequestOptions): Promise<BankLineDetail>;
    /** List countries, currencies and date formats. */
    getAccountingChoices(options?: RequestOptions): Promise<AccountingChoices>;
    /**
     * Send what clients owe.
     * @param environmentUuid The project environment the server credential belongs to.
     */
    sendReceivableInvoices(environmentUuid: string, body: SendReceivableInvoicesRequest, options?: RequestOptions): Promise<SendReceivableInvoicesResponse>;
    /**
     * Collect payments to take off their invoices again.
     * @param environmentUuid The project environment the server credential belongs to.
     */
    collectMatchUndos(environmentUuid: string, options?: RequestOptions): Promise<WaitingMatchUndoList>;
    /**
     * Collect approved payments to record.
     * @param environmentUuid The project environment the server credential belongs to.
     */
    collectReceivableMatches(environmentUuid: string, options?: RequestOptions): Promise<WaitingReceivableMatchList>;
    /**
     * Report what happened to an approved payment.
     * @param environmentUuid The project environment the server credential belongs to.
     */
    reportReceivableMatchResult(environmentUuid: string, matchUuid: string, body: ReportReceivableMatchResultRequest, options?: RequestOptions): Promise<ReceivableMatch>;
    /**
     * Report whether a payment was taken off its invoice.
     * @param environmentUuid The project environment the server credential belongs to.
     */
    reportMatchUndo(environmentUuid: string, matchUuid: string, body: ReportMatchUndoRequest, options?: RequestOptions): Promise<ReceivableMatch>;
    /**
     * Find open invoices.
     * @param search Part of an invoice number or client name.
     */
    listReceivableInvoices(search?: string, options?: RequestOptions): Promise<ReceivableInvoiceList>;
    /** Add a registered company. */
    addLegalEntity(body: AddLegalEntityRequest, options?: RequestOptions): Promise<LegalEntity>;
    /** List registered companies. */
    listLegalEntities(options?: RequestOptions): Promise<LegalEntityList>;
    /** List approved matches and their results. */
    listReceivableMatches(query?: ListReceivableMatchesQuery, options?: RequestOptions): Promise<ReceivableMatchList>;
    /** Take a payment off the wrong invoice, or move it to another. */
    undoReceivableMatch(matchUuid: string, body: UndoReceivableMatchRequest, options?: RequestOptions): Promise<BankLineDetail>;
    /** Add a bank account. */
    addPaymentAccount(body: AddPaymentAccountRequest, options?: RequestOptions): Promise<PaymentAccount>;
    /** List bank accounts. */
    listPaymentAccounts(options?: RequestOptions): Promise<PaymentAccountList>;
    /** Upload a bank statement. */
    uploadBankStatement(accountUuid: string, body: UploadBankStatementRequest, options?: RequestOptions): Promise<BankStatement>;
    /** Check a bank statement without storing it. */
    previewBankStatement(accountUuid: string, body: PreviewBankStatementRequest, options?: RequestOptions): Promise<PreviewBankStatementResponse>;
    /** Save how to read a bank's CSV. */
    createStatementLayout(body: SaveStatementLayoutRequest, options?: RequestOptions): Promise<StatementLayout>;
    /** List saved CSV mappings. */
    listStatementLayouts(options?: RequestOptions): Promise<StatementLayoutList>;
    /** Change how to read a bank's CSV. */
    updateStatementLayout(layoutUuid: string, body: SaveStatementLayoutRequest, options?: RequestOptions): Promise<StatementLayout>;
    /** Delete a saved CSV mapping. */
    deleteStatementLayout(layoutUuid: string, options?: RequestOptions): Promise<void>;
    /**
     * List uploaded bank statements.
     * @param limit How many to return. 50 when left out, 100 at most.
     */
    listBankStatements(limit?: number, options?: RequestOptions): Promise<BankStatementList>;
    /** Show whether any payment is stuck. */
    getAccountingStatus(options?: RequestOptions): Promise<AccountingStatus>;
}
