import { type ApiRequester, type CompanyRequestOptions, type RequestOptions } from "./request.js";
/** Accept partner invitation. */
export type AcceptBillingPartnerInvitationRequest = {
    /** Secret: never log it. */
    code: string;
};
/** Accepted partner invitation. */
export type AcceptedBillingPartnerInvitation = {
    sellerCompanyName: string;
};
/** Account. */
export type MerchantAccount = {
    accountUuid: string;
    sellerCompanyUuid: string;
    merchantId: string;
    mode: MerchantAccountMode;
    revision: number;
    status: MerchantAccountStatus;
    refundsEnabled: boolean;
    businessTimeZone: string;
    updatedAt: string;
};
/** Account mode. */
export type MerchantAccountMode = "live" | "test";
/** Account status. */
export type MerchantAccountStatus = "active" | "revoked";
/** Accounting document. */
export type AccountingDocument = {
    number: string;
    issuedAt: string;
    lines: StorefrontQuoteLine[];
    totals: StorefrontTotals;
};
/** Accounting earning allocation. */
export type AccountingEarningAllocation = {
    earningMovementUuid: string;
    amountMinor: string;
};
/** Accounting export. */
export type AccountingExport = {
    sellerCompanyUuid: string;
    month: string;
    businessTimeZone: string;
    records: AccountingRecord[];
    sourceGaps: AccountingGap[];
    nextAfter?: string;
};
/** Accounting export source gaps. */
export type AccountingGap = "provider_fee_evidence_missing" | "provider_net_deposit_evidence_missing" | "provider_settlement_batch_reference_missing";
/** Accounting movement. */
export type AccountingMovement = {
    feeKind: AccountingFeeKind;
    partnerCompanyUuid: string;
    paymentUuid: string;
    termsUuid: string;
    lineNumber: number;
    availableOn: string;
    partnerDelta: StorefrontMoney;
    sellerCutDelta: StorefrontMoney;
    originalMovementUuid?: string;
};
/** Accounting movement fee kind. */
export type AccountingFeeKind = "product_fee" | "referral_fee";
/** Accounting payment. */
export type AccountingPayment = {
    amount: StorefrontMoney;
    verifiedAt: string;
    provider: string;
    providerReference: string;
    postingBasis: AccountingPostingBasis;
    providerAccountUuid?: string;
    providerReceivedAt?: string;
};
/** Accounting payment posting basis. */
export type AccountingPostingBasis = "provider_received_at" | "recorded_received_date" | "verification_date";
/** Accounting payout. */
export type AccountingPayout = {
    partnerCompanyUuid: string;
    amount: StorefrontMoney;
    externalReference: string;
    paidAt: string;
    preferenceUuid: string;
    taxDisclosureUuid: string;
    allocations: AccountingEarningAllocation[];
};
/** Accounting projection gap. */
export type AccountingProjectionGap = {
    outcome: string;
    failureCode?: string;
};
/** Accounting record. */
export type AccountingRecord = {
    kind: AccountingRecordKind;
    recordUuid: string;
    postedOn: string;
    appUuid?: string;
    buyerCompanyUuid?: string;
    document?: AccountingDocument;
    invoiceNumber?: string;
    invoiceUuid?: string;
    partnerMovement?: AccountingMovement;
    partnerPayout?: AccountingPayout;
    partnerProjectionGap?: AccountingProjectionGap;
    partnerSetOff?: AccountingSetOff;
    paymentAllocation?: AccountingPayment;
    refund?: AccountingRefund;
};
/** Accounting record kind. */
export type AccountingRecordKind = "invoice" | "credit_note" | "payment_allocation" | "refund" | "partner_movement" | "partner_payout" | "partner_setoff" | "partner_setoff_reversal" | "partner_product_projection_gap" | "partner_referral_projection_gap";
/** Accounting refund. */
export type AccountingRefund = {
    amount: StorefrontMoney;
    paymentUuid: string;
    processedAt: string;
    provider: string;
    providerReference: string;
    providerAccountUuid?: string;
};
/** Accounting set off. */
export type AccountingSetOff = {
    setOffUuid: string;
    partnerCompanyUuid: string;
    amount: StorefrontMoney;
    occurredAt: string;
    preferenceUuid: string;
    taxDisclosureUuid: string;
    allocations: AccountingEarningAllocation[];
    creditNoteUuid?: string;
};
/** Analytics destination. */
export type StorefrontAnalyticsDestination = {
    enabled: boolean;
    siteUuid?: string;
};
/** Balance. */
export type PartnerFeeBalanceCurrency = {
    held: StorefrontMoney;
    available: StorefrontMoney;
    negative: StorefrontMoney;
};
/** Billing contact. */
export type StorefrontBillingContact = {
    companyUuid: string;
    name: string;
    email: string;
};
/** Bind request. */
export type RegisterStorefront = {
    slug: string;
    appUuid: string;
};
/** Binding. */
export type StorefrontBinding = {
    slug: string;
    sellerCompanyUuid: string;
    appUuid: string;
    createdAt: string;
};
/** Capacity grant. */
export type StorefrontCapacityGrant = {
    extraProducersPerSpacePerUnit?: number;
    extraSpacesPerUnit?: number;
};
/** Cart. */
export type StorefrontCart = {
    cartUuid: string;
    revision: number;
    status: StorefrontCartStatus;
    currency: string;
    createdAt: string;
    lines: StorefrontCartLine[];
};
/** Cart line. */
export type StorefrontCartLine = {
    offerUuid: string;
    priceRevisionUuid: string;
    quantity: string;
};
/** Cart status. */
export type StorefrontCartStatus = "open" | "checked_out";
/** Catalogue view. */
export type StorefrontCatalogue = {
    canPublish: boolean;
    offers: StorefrontOffer[];
};
/** Certificate. */
export type UsageCertificate = {
    enrollmentUuid: string;
    closedAt: string;
    line: UsagePricedLine;
};
/** Configure request. */
export type ConfigureMerchant = {
    merchantId: string;
    businessTimeZone: string;
    /** Secret: never log it. */
    checkoutSecretKey: string;
    /** Secret: never log it. */
    paymentsReadToken: string;
    /** Revision being replaced; omitted for the first configuration. */
    expectedRevision?: number;
    /** Omitted means false. */
    refundsEnabled?: boolean;
};
/** Create purchase handoff body. */
export type CreateStorefrontPurchaseHandoff = {
    orderReference: string;
    offerUuid: string;
    amount: StorefrontMoney;
};
/** Credit note. */
export type StorefrontCreditNote = {
    creditNoteUuid: string;
    creditNoteNumber: string;
    status: string;
    issuedAt: string;
    reason: string;
    lines: StorefrontQuoteLine[];
    totals: StorefrontTotals;
    invoiceUuid: string;
    invoiceNumber: string;
    invoiceIssuedAt: string;
    billTo: StorefrontBillingContact;
    sellerName: string;
};
/** Credit note view. */
export type StorefrontCreditNoteSummary = {
    creditNoteUuid: string;
    creditNoteNumber: string;
    totals: StorefrontTotals;
};
/** Data space capacity. */
export type StorefrontDataSpaceCapacity = {
    extraSpacesPerUnit: number;
    extraProducersPerSpacePerUnit: number;
};
/** Enroll usage. */
export type EnrollUsageRequest = {
    tariffRevisionUuid: string;
    periodStart: string;
    closeNotBefore: string;
    dataSpaceCompanyUuid?: string;
};
/** Enrollment. */
export type UsageEnrollment = {
    enrollmentUuid: string;
};
/** Invoice. */
export type UsageIssuedInvoice = {
    invoiceUuid: string;
    invoiceNumber: string;
    status: StorefrontInvoiceStatus;
    issuedAt: string;
    businessTimeZone: string;
    lines: StorefrontQuoteLine[];
    totals: StorefrontTotals;
    scope: StorefrontInvoiceScope;
    billTo: StorefrontBillingContact;
    sellerName: string;
    buyerClientId?: string;
    buyerUserUuid?: string;
    quoteUuid?: string;
    storefrontSlug?: string;
    usage?: UsageCertificate;
};
/** Invoice notice. */
export type InvoiceNotice = {
    status: InvoiceNoticeStatus;
    reason?: InvoiceNoticeReason;
};
/** Invoice notice reason. */
export type InvoiceNoticeReason = "invalid_document" | "payload_mismatch";
/** Invoice notice status. */
export type InvoiceNoticeStatus = "pending" | "queued" | "sent" | "failed" | "unknown" | "seller_unavailable" | "review_required";
/** Invoice set off. */
export type StorefrontSetOff = {
    setOffUuid: string;
    invoiceUuid: string;
    amount: StorefrontMoney;
    appliedAt: string;
    appliedOn: string;
    preferenceUuid: string;
    taxDisclosureUuid: string;
    reversal?: StorefrontSetOffReversal;
};
/** Invoice set off eligibility. */
export type StorefrontSetOffEligibility = {
    eligible: boolean;
};
/** Invoice set off reversal. */
export type StorefrontSetOffReversal = {
    creditNoteUuid: string;
    reversedAt: string;
};
/** Invoice status. */
export type StorefrontInvoiceStatus = "open" | "paid";
/** Issue credit note request. */
export type StorefrontAdjustmentRequest = {
    reason: string;
};
/** Issue usage result. */
export type IssueUsageResult = {
    usage: UsageCertificate;
} & ({
    status: "invoice_issued";
    invoice: UsageIssuedInvoice;
} | {
    status: "no_amount_due";
});
/** Issue usage result status. */
export type IssueUsageResultStatus = "invoice_issued" | "no_amount_due";
/** Merchant test request. */
export type VerifyMerchant = {
    appUuid: string;
    invoiceUuid: string;
};
/** Merchant test result. */
export type VerifyMerchantResult = {
    verified: boolean;
};
/** Merchant view. */
export type MerchantAccountResponse = {
    account?: MerchantAccount;
};
/** Meter. */
export type UsageMeter = {
    slug: string;
    version: number;
    unit: string;
};
/** Money. */
export type StorefrontMoney = {
    currency: string;
    /** Whole number sent as a string. */
    amountMinor: string;
};
/** Offer. */
export type StorefrontOffer = {
    offerUuid: string;
    name: string;
    billingInterval: string;
    priceRevision: StorefrontPriceRevision;
    complementaryForOfferUuid?: string;
    dataSpaceCapacity?: StorefrontDataSpaceCapacity;
    telemetryRetention?: TelemetryRetentionGrant;
};
/** Owned storefronts. */
export type OwnedStorefronts = {
    sellerCompanyUuid: string;
    storefronts: StorefrontBinding[];
};
/** Partner balance. */
export type PartnerFeeBalance = {
    sellerCompanyUuid: string;
    partnerCompanyUuid: string;
    asOf: string;
    currencies: PartnerFeeBalanceCurrency[];
};
/** Partner invitation. */
export type BillingPartnerInvitation = {
    /** Secret: never log it. */
    code: string;
    expiresAt: string;
};
/** Partner page. */
export type BillingPartnerPage = {
    partners: BillingPartner[];
    nextAfter?: string;
};
/** Partner payout. */
export type PartnerPayout = {
    payoutUuid: string;
    partnerCompanyUuid: string;
    externalReference: string;
    amount: StorefrontMoney;
    paidAt: string;
    paidOn: string;
    recordedAt: string;
    preferenceUuid: string;
    taxDisclosureUuid: string;
};
/** Partner payout page. */
export type PartnerPayoutPage = {
    payouts: PartnerPayout[];
    nextBefore?: string;
};
/** Partner seller. */
export type BillingPartnerSeller = {
    sellerCompanyUuid: string;
    name: string;
    active: boolean;
};
/** Partner seller page. */
export type BillingPartnerSellerPage = {
    sellers: BillingPartnerSeller[];
    nextAfter?: string;
};
/** Partner settlement preference. */
export type PartnerSettlementPreference = {
    preferenceUuid: string;
    mode: PartnerSettlementMode;
    effectiveFrom: string;
    recordedAt: string;
};
/** Partner settlement preference mode. */
export type PartnerSettlementMode = "payout" | "set_off";
/** Partner settlement selection. */
export type PartnerSettlementSelection = {
    sellerCompanyUuid: string;
    partnerCompanyUuid: string;
    current?: PartnerSettlementPreference;
    next?: PartnerSettlementPreference;
};
/** Partner tax disclosure. */
export type PartnerTaxDisclosure = {
    disclosureUuid: string;
    status: PartnerTaxDisclosureStatus;
    jurisdiction: string;
    effectiveFrom: string;
    recordedAt: string;
    registrationNumber?: string;
};
/** Partner tax disclosure selection. */
export type PartnerTaxDisclosureSelection = {
    sellerCompanyUuid: string;
    partnerCompanyUuid: string;
    current?: PartnerTaxDisclosure;
    next?: PartnerTaxDisclosure;
};
/** Partner tax disclosure status. */
export type PartnerTaxDisclosureStatus = "registered" | "not_registered";
/** Period. */
export type UsagePeriod = {
    start: string;
    endExclusive: string;
};
/** Price revision. */
export type StorefrontPriceRevision = {
    priceRevisionUuid: string;
    revision: number;
    unitPrice: StorefrontUnitPrice;
    taxTreatment: string;
    effectiveFrom: string;
    taxRate: string;
    taxLabel: string;
};
/** Priced line. */
export type UsagePricedLine = {
    scope: StorefrontUsageScope;
    period: UsagePeriod;
    source: StorefrontPriceSource;
    tariff: UsageTariffRevision;
    /** Whole number sent as a string. */
    quantity: string;
    rounding: string;
    windows: UsageWindowEvidence[];
    netAmount: StorefrontMoney;
    taxAmount: StorefrontMoney;
    grossAmount: StorefrontMoney;
};
/** Product terms page. */
export type PartnerProductTermsPage = {
    versions: PartnerProductTermsVersion[];
    nextBefore?: string;
};
/** Product terms version. */
export type PartnerProductTermsVersion = {
    termsUuid: string;
    partnerCompanyUuid: string;
    effectiveFrom: string;
    currency: string;
    unitCost: string;
    sellerCut: string;
    holdDays: number;
    signedAgreementAttested: boolean;
    agreementDate: string;
    agreementReference: string;
    recordedByClientId?: string;
    recordedByUserUuid?: string;
};
/** Publish capacity offer. */
export type PublishStorefrontCapacityOffer = {
    offerUuid: string;
    name: string;
    unitPrice: StorefrontUnitPrice;
    taxRate: string;
    taxLabel: string;
    dataSpaceCapacity: StorefrontCapacityGrant;
    /** Omitted means no interval. */
    billingInterval?: PublishStorefrontCapacityOfferBillingInterval;
    /** Omitted means now. */
    effectiveFrom?: string;
};
/** Omitted means no interval. */
export type PublishStorefrontCapacityOfferBillingInterval = "" | "month";
/** Publish offer. */
export type StorefrontPublishOffer = {
    name: string;
    unitPrice: StorefrontUnitPrice;
    taxRate: string;
    taxLabel: string;
    /** Omitted means no interval. */
    billingInterval?: StorefrontPublishOfferBillingInterval;
    complementaryForOfferUuid?: string;
    /** Omitted means now. */
    effectiveFrom?: string;
    offerUuid?: string;
};
/** Omitted means no interval. */
export type StorefrontPublishOfferBillingInterval = "" | "month";
/** Publish product terms. */
export type PublishPartnerProductTermsRequest = {
    partnerCompanyUuid: string;
    effectiveFrom: string;
    agreementDate: string;
    agreementReference: string;
    signedAgreementAttested: boolean;
    unitCost: string;
    sellerCut: string;
};
/** Publish referral terms. */
export type PublishReferralTerms = {
    code: string;
    effectiveFrom: string;
    agreementDate: string;
    agreementReference: string;
    signedAgreementAttested: boolean;
    share: string;
    months: number;
    /** Omitted means the default hold. */
    holdDays?: number;
};
/** Publish usage tariff. */
export type PublishUsageTariffRequest = {
    tariffRevisionUuid: string;
    productUuid: string;
    description: string;
    meter: UsageMeter;
    effectiveFrom: string;
    rate: StorefrontUsageRate;
    tax: StorefrontTaxRate;
    effectiveTo?: string;
};
/** Purchase handoff view. */
export type StorefrontPurchaseHandoff = {
    checkoutPath: string;
    handoffUuid: string;
    orderReference: string;
    offerUuid: string;
    amount: StorefrontMoney;
    expiresAt: string;
    settled: boolean;
    cancelled: boolean;
    invoiceUuid?: string;
};
/** Purchase view. */
export type StorefrontPurchase = {
    invoiceUuid: string;
    invoiceNumber: string;
    status: StorefrontInvoiceStatus;
    totals: StorefrontTotals;
    activationStatus?: StorefrontPurchaseActivationStatus;
    checkoutState?: StorefrontCheckoutState;
    creditNote?: StorefrontCreditNoteSummary;
    invoiceNotice?: InvoiceNotice;
    paymentStatus?: StorefrontPaymentStatus;
    paymentUrl?: string;
    receipt?: StorefrontReceipt;
    refund?: StorefrontRefund;
    setOff?: StorefrontSetOff;
    usage?: UsageCertificate;
};
/** Purchase view activation status. */
export type StorefrontPurchaseActivationStatus = "pending" | "applied" | "review_required";
/** Purchase view checkout state. */
export type StorefrontCheckoutState = "creating" | "ready" | "review_required";
/** Purchase view payment status. */
export type StorefrontPaymentStatus = "pending" | "settled" | "failed";
/** Quote. */
export type StorefrontQuote = {
    quoteUuid: string;
    cartUuid: string;
    cartRevision: number;
    issuedAt: string;
    expiresAt: string;
    lines: StorefrontQuoteLine[];
    totals: StorefrontTotals;
};
/** Quote line. */
export type StorefrontQuoteLine = {
    lineNumber: number;
    offerUuid: string;
    priceRevisionUuid: string;
    description: string;
    quantity: string;
    unitPrice: StorefrontUnitPrice;
    extensionRounding: string;
    servicePeriod: StorefrontServicePeriod;
    netAmount: StorefrontMoney;
    tax: StorefrontTax;
    grossAmount: StorefrontMoney;
};
/** Rate. */
export type StorefrontUsageRate = {
    currency: string;
    majorAmount: string;
    /** Whole number sent as a string. */
    perUnits: string;
};
/** Receipt. */
export type StorefrontReceipt = {
    receiptUuid: string;
    receiptNumber: string;
    invoiceUuid: string;
    paymentUuid: string;
    issuedAt: string;
    amountReceived: StorefrontMoney;
    delivery: StorefrontReceiptDelivery;
};
/** Receipt delivery. */
export type StorefrontReceiptDelivery = {
    channel: string;
    notificationSourceKey: string;
    status: string;
};
/** Receipt template selection. */
export type StorefrontReceiptTemplateSelection = {
    revision?: string;
    selectedAt?: string;
};
/** Record partner payout. */
export type RecordPartnerPayoutRequest = {
    externalReference: string;
    amount: StorefrontMoney;
    paidAt: string;
};
/** Record partner settlement preference. */
export type RecordPartnerSettlementPreferenceRequest = {
    preferenceUuid: string;
    mode: PartnerSettlementMode;
    effectiveFrom?: string;
};
/** Record partner tax disclosure. */
export type RecordPartnerTaxDisclosureRequest = {
    disclosureUuid: string;
    status: RecordPartnerTaxDisclosureRequestStatus;
    jurisdiction: string;
    effectiveFrom?: string;
    registrationNumber?: string;
};
/** Record partner tax disclosure status. */
export type RecordPartnerTaxDisclosureRequestStatus = "registered" | "not_registered";
/** Referral code terms. */
export type ReferralCodeTerms = {
    versions: ReferralTermsVersion[];
    businessTimeZone?: string;
    code?: string;
    nextBefore?: string;
};
/** Referral review item. */
export type ReferralReviewItem = {
    attributionUuid: string;
    eventUuid: string;
    buyerCompanyUuid: string;
    partnerCompanyUuid: string;
    invoiceUuid: string;
    eventType: ReferralReviewEventType;
    failureCode: string;
    reviewedAt: string;
    retryEligible: boolean;
    firstReceivedOn?: string;
};
/** Referral review item event type. */
export type ReferralReviewEventType = "billing.invoice.issued" | "billing.invoice.set_off" | "billing.invoice.set_off_reversed" | "billing.payment.settled" | "billing.payment.refunded" | "billing.receipt.issued" | "billing.credit_note.issued";
/** Referral review page. */
export type ReferralReviewPage = {
    reviews: ReferralReviewItem[];
    nextBefore?: string;
};
/** Referral review retry. */
export type ReferralReviewRetry = {
    attributionUuid: string;
    status: ReferralRetryStatus;
    requeuedCount: number;
    hasMore: boolean;
    failureCode?: string;
};
/** Referral review retry status. */
export type ReferralRetryStatus = "blocked" | "requeued" | "no_review_to_retry";
/** Referral terms version. */
export type ReferralTermsVersion = {
    termsUuid: string;
    effectiveFrom: string;
    agreementDate: string;
    agreementReference: string;
    share: string;
    months: number;
    holdDays: number;
    recordedByClientId?: string;
    recordedByUserUuid?: string;
};
/** Refund. */
export type StorefrontRefund = {
    refundUuid: string;
    invoiceUuid: string;
    paymentUuid: string;
    status: StorefrontRefundStatus;
    amount: StorefrontMoney;
    requestedAt: string;
    processedAt?: string;
};
/** Refund status. */
export type StorefrontRefundStatus = "submitting" | "pending" | "succeeded" | "review_required";
/** Registered partner. */
export type BillingPartner = {
    partnerCompanyUuid: string;
    name: string;
    active: boolean;
};
/** Revoke request. */
export type RevokeMerchant = {
    expectedRevision: number;
};
/** Scope. */
export type StorefrontInvoiceScope = {
    sellerCompanyUuid: string;
    appUuid: string;
    buyerCompanyUuid: string;
};
/** Select analytics destination. */
export type SelectStorefrontAnalyticsDestination = {
    siteUuid: string;
};
/** Select receipt template request. */
export type SelectStorefrontReceiptTemplate = {
    revision: string;
};
/** Seller invoice item. */
export type SellerInvoiceItem = {
    invoiceUuid: string;
    invoiceNumber: string;
    issuedAt: string;
    totals: StorefrontTotals;
    status: StorefrontInvoiceStatus;
    checkoutState?: StorefrontCheckoutState;
    creditNoteUuid?: string;
    paymentStatus?: StorefrontPaymentStatus;
    refundStatus?: StorefrontRefundStatus;
};
/** Seller invoice list. */
export type SellerInvoiceList = {
    invoices: SellerInvoiceItem[];
    nextBefore?: string;
};
/** Service period. */
export type StorefrontServicePeriod = {
    start: string;
    endExclusive: string;
};
/** Set quantity request. */
export type StorefrontLineQuantity = {
    quantity: string;
};
/** Source. */
export type StorefrontPriceSource = {
    accountCompanyUuid: string;
    meter: UsageMeter;
    dataSpaceCompanyUuid?: string;
};
/** Statement. */
export type StorefrontPartnerStatement = {
    sellerCompanyUuid: string;
    appUuid: string;
    partnerCompanyUuid: string;
    month: string;
    movements: StorefrontPartnerMovement[];
    nextCursor?: string;
};
/** Statement earning. */
export type StorefrontPartnerEarning = {
    gross: StorefrontMoney;
    tax: StorefrontMoney;
    net: StorefrontMoney;
    costToProvide?: StorefrontMoney;
    remainder?: StorefrontMoney;
};
/** Statement item. */
export type StorefrontPartnerMovement = {
    movementUuid: string;
    kind: StorefrontPartnerMovementKind;
    feeKind: AccountingFeeKind;
    postedOn: string;
    availableOn: string;
    partnerDelta: StorefrontMoney;
    sellerCutDelta: StorefrontMoney;
    termsUuid: string;
    buyerCompanyUuid: string;
    invoiceUuid: string;
    paymentUuid: string;
    lineNumber: number;
    earning?: StorefrontPartnerEarning;
    originalMovementUuid?: string;
};
/** Statement item kind. */
export type StorefrontPartnerMovementKind = "accrual" | "reversal";
/** Tariff revision. */
export type UsageTariffRevision = {
    tariffRevisionUuid: string;
    sellerCompanyUuid: string;
    appUuid: string;
    meter: UsageMeter;
    effectiveFrom: string;
    rate: StorefrontUsageRate;
    tax: StorefrontTaxRate;
    productUuid: string;
    description: string;
    effectiveTo?: string;
};
/** Tax. */
export type StorefrontTax = {
    label: string;
    rate: string;
    rounding: string;
    roundingPoint: string;
    amount: StorefrontMoney;
};
/** Tax rate. */
export type StorefrontTaxRate = {
    label: string;
    rate: string;
};
/** Telemetry retention grant. */
export type TelemetryRetentionGrant = {
    retentionDays: number;
};
/** Totals. */
export type StorefrontTotals = {
    netTotal: StorefrontMoney;
    taxTotal: StorefrontMoney;
    grossTotal: StorefrontMoney;
};
/** Unit price. */
export type StorefrontUnitPrice = {
    currency: string;
    amount: string;
};
/** Usage enrollment item. */
export type UsageEnrollmentItem = {
    enrollmentUuid: string;
    tariffDescription: string;
    tariffRevisionUuid: string;
    periodStart: string;
    closeNotBefore: string;
    status: UsageEnrollmentItemStatus;
    closedAt?: string;
    dataSpaceCompanyUuid?: string;
    dataSpaceName?: string;
    invoiceUuid?: string;
};
/** Usage enrollment item status. */
export type UsageEnrollmentItemStatus = "awaiting_cutoff" | "awaiting_closure" | "certified" | "invoice_issued";
/** Usage enrollment page. */
export type UsageEnrollmentPage = {
    canSchedule: boolean;
    enrollments: UsageEnrollmentItem[];
    nextBefore?: string;
};
/** Usage invoice opt in. */
export type UsageInvoiceOptIn = {
    /** Must be true: the explicit consent to scheduled issuance. */
    invoiceOnlyAttested: boolean;
    /** Address to bill. Custd platform staff must send it; members omit it. */
    buyerEmail?: string;
};
/** Usage schedule. */
export type UsageSchedule = {
    enrollmentUuid: string;
    state: UsageScheduleState;
    consentedAt: string;
    attempts: number;
    consentBasis: UsageConsentBasis;
    completedAt?: string;
    /** The machine that agreed; absent when a person did. */
    consentedByClientId?: string;
    /** The person who agreed; absent when a machine did. */
    consentedByUserUuid?: string;
    invoiceNotice?: InvoiceNotice;
    invoiceUuid?: string;
    nextAttemptAt?: string;
    reason?: UsageScheduleReason;
};
/** Usage schedule consent basis. */
export type UsageConsentBasis = "company_member" | "superadmin" | "platform_operator";
/** Usage schedule reason. */
export type UsageScheduleReason = "coverage_pending" | "billing_unavailable" | "contact_unavailable" | "support_automation_off";
/** Usage schedule state. */
export type UsageScheduleState = "scheduled" | "cancelled" | "invoice_issued" | "no_amount_due" | "review_required";
/** Usage scope. */
export type StorefrontUsageScope = {
    sellerCompanyUuid: string;
    appUuid: string;
    buyerCompanyUuid: string;
};
/** Usage tariff page. */
export type UsageTariffPage = {
    tariffs: UsageTariffRevision[];
    nextBefore?: string;
};
/** Window evidence. */
export type UsageWindowEvidence = {
    period: UsagePeriod;
    /** Whole number sent as a string. */
    quantity: string;
    state: UsageWindowEvidenceState;
    /** Whole number sent as a string. */
    sourceWatermark: string;
    correctionGeneration: number;
    calculationVersion: number;
};
/** Window evidence state. */
export type UsageWindowEvidenceState = "final" | "corrected" | "certified";
/** What `readAccountingExport` asks for. */
export type AccountingExportRequest = {
    /** Month to export, YYYY-MM. */
    month: string;
    /** IANA time zone of the seller's business day. */
    businessTimeZone: string;
    /** nextAfter from the previous page. */
    after?: string;
};
/** What `listBillingPartners` asks for. */
export type BillingPartnerPageRequest = {
    /** nextAfter from the previous page. */
    after?: string;
};
/** What `listReferralReviews` asks for. */
export type PartnerReferralPageRequest = {
    /** nextBefore from the previous page. */
    before?: string;
};
/** What `getPartnerFeeBalance` asks for. */
export type PartnerFeeBalanceRequest = {
    /** Balance date, YYYY-MM-DD. */
    asOf: string;
};
/** What `listPartnerPayouts` asks for. */
export type PartnerPayoutPageRequest = {
    /** Partner company UUID. */
    partnerCompanyUuid: string;
    /** nextBefore from the previous page. */
    before?: string;
};
/** What `getPartnerStatement` asks for. */
export type StorefrontPartnerStatementRequest = {
    /** Storefront slug. */
    storefront: string;
    /** Partner company UUID. */
    partnerCompanyUuid: string;
    /** Statement month, YYYY-MM. */
    month: string;
    /** nextCursor from the previous page. */
    cursor?: string;
};
/** What `listPartnerProductTerms` asks for. */
export type PartnerProductTermsPageRequest = {
    /** Storefront slug. */
    storefront: string;
    /** Offer UUID. */
    offerUuid: string;
    /** nextBefore from the previous page. */
    before?: string;
};
/** What `listSellerInvoices` asks for. */
export type SellerInvoiceListRequest = {
    /** Storefront slug. */
    storefront: string;
    /** nextBefore from the previous page. */
    before?: string;
};
/** The options of `checkout`. */
export type StorefrontInvoiceOptions = CompanyRequestOptions & {
    /** Address to bill. Custd platform staff must send it; members omit it. */
    buyerEmail?: string;
};
/** What `listUsageEnrollments` asks for. */
export type StorefrontUsagePageRequest = {
    /** Storefront slug. */
    storefront: string;
    /** nextBefore from the previous page. */
    before?: string;
};
/** Storefronts, quotes, purchases, invoices, partners and usage billing. */
export declare class StorefrontClient {
    private readonly request;
    private readonly actingCompanySlug;
    constructor(request: ApiRequester, actingCompanySlug?: string);
    /** Get your merchant account. */
    getMerchant(options?: CompanyRequestOptions): Promise<MerchantAccountResponse>;
    /** Configure your merchant account. */
    configureMerchant(body: ConfigureMerchant, options?: CompanyRequestOptions): Promise<MerchantAccountResponse>;
    /** Revoke your merchant account. */
    revokeMerchant(body: RevokeMerchant, options?: CompanyRequestOptions): Promise<MerchantAccountResponse>;
    /** Verify merchant credentials against a settled invoice. */
    verifyMerchant(body: VerifyMerchant, options?: CompanyRequestOptions): Promise<VerifyMerchantResult>;
    /** Export a month of accounting records. */
    readAccountingExport(query: AccountingExportRequest, options?: CompanyRequestOptions): Promise<AccountingExport>;
    /** List your billing partners. */
    listBillingPartners(query?: BillingPartnerPageRequest, options?: CompanyRequestOptions): Promise<BillingPartnerPage>;
    /** Invite a billing partner. */
    createBillingPartnerInvitation(options?: CompanyRequestOptions): Promise<BillingPartnerInvitation>;
    /** Accept a partner invitation. */
    acceptBillingPartnerInvitation(body: AcceptBillingPartnerInvitationRequest, options?: CompanyRequestOptions): Promise<AcceptedBillingPartnerInvitation>;
    /** List referrals that need review. */
    listReferralReviews(query?: PartnerReferralPageRequest, options?: CompanyRequestOptions): Promise<ReferralReviewPage>;
    /**
     * Retry a referral that needs review.
     * @param attribution Referral attribution UUID.
     */
    retryReferralReview(attribution: string, options?: CompanyRequestOptions): Promise<ReferralReviewRetry>;
    /** List the sellers you partner with. */
    listBillingPartnerSellers(query?: BillingPartnerPageRequest, options?: CompanyRequestOptions): Promise<BillingPartnerSellerPage>;
    /**
     * Choose how a seller settles your fees.
     * @param seller Seller company UUID.
     */
    recordPartnerSettlementPreference(seller: string, body: RecordPartnerSettlementPreferenceRequest, options?: CompanyRequestOptions): Promise<PartnerSettlementPreference>;
    /**
     * Get how a seller settles your fees.
     * @param seller Seller company UUID.
     */
    getSellerSettlementPreference(seller: string, options?: CompanyRequestOptions): Promise<PartnerSettlementSelection>;
    /**
     * Disclose your tax status to a seller.
     * @param seller Seller company UUID.
     */
    recordPartnerTaxDisclosure(seller: string, body: RecordPartnerTaxDisclosureRequest, options?: CompanyRequestOptions): Promise<PartnerTaxDisclosure>;
    /**
     * Get the tax status you disclosed to a seller.
     * @param seller Seller company UUID.
     */
    getSellerTaxDisclosure(seller: string, options?: CompanyRequestOptions): Promise<PartnerTaxDisclosureSelection>;
    /**
     * Get the fee balance of a partner.
     * @param partner Partner company UUID.
     */
    getPartnerFeeBalance(partner: string, query: PartnerFeeBalanceRequest, options?: CompanyRequestOptions): Promise<PartnerFeeBalance>;
    /**
     * Record a payout to a partner.
     * @param partner Partner company UUID.
     */
    recordPartnerPayout(partner: string, body: RecordPartnerPayoutRequest, options?: CompanyRequestOptions): Promise<PartnerPayout>;
    /** List payouts to a partner. */
    listPartnerPayouts(query: PartnerPayoutPageRequest, options?: CompanyRequestOptions): Promise<PartnerPayoutPage>;
    /**
     * Publish referral terms for a partner.
     * @param partner Partner company UUID.
     */
    publishPartnerReferralTerms(partner: string, body: PublishReferralTerms, options?: CompanyRequestOptions): Promise<ReferralCodeTerms>;
    /**
     * List the referral terms of a partner.
     * @param partner Partner company UUID.
     */
    listPartnerReferralTerms(partner: string, query?: PartnerReferralPageRequest, options?: CompanyRequestOptions): Promise<ReferralCodeTerms>;
    /**
     * Get how a partner wants fees settled.
     * @param partner Partner company UUID.
     */
    getPartnerSettlementPreference(partner: string, options?: CompanyRequestOptions): Promise<PartnerSettlementSelection>;
    /**
     * Get the tax status a partner disclosed.
     * @param partner Partner company UUID.
     */
    getPartnerTaxDisclosure(partner: string, options?: CompanyRequestOptions): Promise<PartnerTaxDisclosureSelection>;
    /** Get the monthly fee statement of a partner. */
    getPartnerStatement(query: StorefrontPartnerStatementRequest, options?: CompanyRequestOptions): Promise<StorefrontPartnerStatement>;
    /**
     * Publish partner terms for an offer.
     * @param storefront Storefront slug.
     * @param offer Offer UUID.
     */
    publishPartnerProductTerms(storefront: string, offer: string, body: PublishPartnerProductTermsRequest, options?: CompanyRequestOptions): Promise<PartnerProductTermsVersion>;
    /** List the partner terms of an offer. */
    listPartnerProductTerms(query: PartnerProductTermsPageRequest, options?: CompanyRequestOptions): Promise<PartnerProductTermsPage>;
    /** Bind a storefront slug to an app. */
    registerStorefront(body: RegisterStorefront, options?: CompanyRequestOptions): Promise<StorefrontBinding>;
    /** List your storefronts. */
    listOwnedStorefronts(options?: CompanyRequestOptions): Promise<OwnedStorefronts>;
    /**
     * Get the site a storefront reports to.
     * @param storefront Storefront slug.
     */
    getAnalyticsDestination(storefront: string, options?: CompanyRequestOptions): Promise<StorefrontAnalyticsDestination>;
    /**
     * Select the site a storefront reports to.
     * @param storefront Storefront slug.
     */
    selectAnalyticsDestination(storefront: string, body: SelectStorefrontAnalyticsDestination, options?: CompanyRequestOptions): Promise<StorefrontAnalyticsDestination>;
    /**
     * Stop a storefront reporting to a site.
     * @param storefront Storefront slug.
     */
    disableAnalyticsDestination(storefront: string, options?: CompanyRequestOptions): Promise<StorefrontAnalyticsDestination>;
    /**
     * Publish an offer that sells data-space capacity.
     * @param storefront Storefront slug.
     */
    publishCapacityOffer(storefront: string, body: PublishStorefrontCapacityOffer, options?: RequestOptions): Promise<StorefrontOffer>;
    /** List the invoices a storefront issued. */
    listSellerInvoices(query: SellerInvoiceListRequest, options?: CompanyRequestOptions): Promise<SellerInvoiceList>;
    /**
     * Create a purchase handoff.
     * @param storefront Storefront slug.
     */
    createPurchaseHandoff(storefront: string, body: CreateStorefrontPurchaseHandoff, options?: CompanyRequestOptions): Promise<StorefrontPurchaseHandoff>;
    /**
     * Get a purchase handoff.
     * @param storefront Storefront slug.
     * @param handoff Purchase handoff UUID.
     */
    getPurchaseHandoff(storefront: string, handoff: string, options?: CompanyRequestOptions): Promise<StorefrontPurchaseHandoff>;
    /**
     * Cancel a purchase handoff.
     * @param storefront Storefront slug.
     * @param handoff Purchase handoff UUID.
     */
    cancelPurchaseHandoff(storefront: string, handoff: string, options?: CompanyRequestOptions): Promise<StorefrontPurchaseHandoff>;
    /**
     * Get the receipt template of a storefront.
     * @param storefront Storefront slug.
     */
    getReceiptTemplate(storefront: string, options?: CompanyRequestOptions): Promise<StorefrontReceiptTemplateSelection>;
    /**
     * Select the receipt template of a storefront.
     * @param storefront Storefront slug.
     */
    selectReceiptTemplate(storefront: string, body: SelectStorefrontReceiptTemplate, options?: CompanyRequestOptions): Promise<StorefrontReceiptTemplateSelection>;
    /**
     * Open a cart.
     * @param storefront Storefront slug.
     */
    createCart(storefront: string, options?: CompanyRequestOptions): Promise<StorefrontCart>;
    /**
     * Get a cart.
     * @param storefront Storefront slug.
     * @param cart Cart UUID.
     */
    getCart(storefront: string, cart: string, options?: CompanyRequestOptions): Promise<StorefrontCart>;
    /**
     * Set the quantity of an offer in a cart.
     * @param storefront Storefront slug.
     * @param cart Cart UUID.
     * @param offer Offer UUID.
     */
    updateLine(storefront: string, cart: string, offer: string, body: StorefrontLineQuantity, options?: CompanyRequestOptions): Promise<StorefrontCart>;
    /**
     * Quote a cart.
     * @param storefront Storefront slug.
     * @param cart Cart UUID.
     */
    createQuote(storefront: string, cart: string, options?: CompanyRequestOptions): Promise<StorefrontQuote>;
    /**
     * Issue a credit note for an invoice.
     * @param storefront Storefront slug.
     * @param invoice Invoice UUID.
     */
    issueCreditNote(storefront: string, invoice: string, body: StorefrontAdjustmentRequest, options?: CompanyRequestOptions): Promise<StorefrontCreditNote>;
    /**
     * Refund a settled invoice.
     * @param storefront Storefront slug.
     * @param invoice Invoice UUID.
     */
    requestRefund(storefront: string, invoice: string, body: StorefrontAdjustmentRequest, options?: CompanyRequestOptions): Promise<StorefrontRefund>;
    /**
     * Refresh a refund from the payment provider.
     * @param storefront Storefront slug.
     * @param invoice Invoice UUID.
     */
    reconcileRefund(storefront: string, invoice: string, options?: CompanyRequestOptions): Promise<StorefrontRefund>;
    /**
     * Publish an offer or a new price for it.
     * @param storefront Storefront slug.
     */
    publishOffer(storefront: string, body: StorefrontPublishOffer, options?: CompanyRequestOptions): Promise<StorefrontOffer>;
    /**
     * List the offers on a storefront.
     * @param storefront Storefront slug.
     */
    listOffers(storefront: string, options?: CompanyRequestOptions): Promise<StorefrontCatalogue>;
    /**
     * Redeem a purchase handoff for a quote.
     * @param storefront Storefront slug.
     * @param handoff Purchase handoff UUID.
     */
    redeemPurchaseHandoff(storefront: string, handoff: string, options?: CompanyRequestOptions): Promise<StorefrontQuote>;
    /**
     * Get a purchase.
     * @param storefront Storefront slug.
     * @param invoice Invoice UUID.
     */
    getPurchase(storefront: string, invoice: string, options?: CompanyRequestOptions): Promise<StorefrontPurchase>;
    /**
     * Start the payment of an invoice.
     * @param storefront Storefront slug.
     * @param invoice Invoice UUID.
     */
    startPayment(storefront: string, invoice: string, options?: CompanyRequestOptions): Promise<StorefrontPurchase>;
    /**
     * Settle an invoice with partner fees.
     * @param storefront Storefront slug.
     * @param invoice Invoice UUID.
     */
    applyStorefrontSetOff(storefront: string, invoice: string, options?: CompanyRequestOptions): Promise<StorefrontSetOff>;
    /**
     * Report whether partner fees can settle an invoice.
     * @param storefront Storefront slug.
     * @param invoice Invoice UUID.
     */
    getStorefrontSetOffEligibility(storefront: string, invoice: string, options?: CompanyRequestOptions): Promise<StorefrontSetOffEligibility>;
    /**
     * Get a quote.
     * @param storefront Storefront slug.
     * @param quote Quote UUID.
     */
    getQuote(storefront: string, quote: string, options?: CompanyRequestOptions): Promise<StorefrontQuote>;
    /**
     * Issue an invoice for a quote and start its payment.
     * @param storefront Storefront slug.
     * @param quote Quote UUID.
     */
    checkout(storefront: string, quote: string, options?: StorefrontInvoiceOptions): Promise<StorefrontPurchase>;
    /**
     * Issue an invoice for a quote without starting a payment.
     * @param storefront Storefront slug.
     * @param quote Quote UUID.
     */
    issueStorefrontInvoice(storefront: string, quote: string, options?: StorefrontInvoiceOptions): Promise<StorefrontPurchase>;
    /**
     * Enroll a month of usage.
     * @param storefront Storefront slug.
     */
    enrollUsage(storefront: string, body: EnrollUsageRequest, options?: CompanyRequestOptions): Promise<UsageEnrollment>;
    /** List usage enrollments. */
    listUsageEnrollments(query: StorefrontUsagePageRequest, options?: CompanyRequestOptions): Promise<UsageEnrollmentPage>;
    /**
     * Issue the invoice of a usage enrollment.
     * @param storefront Storefront slug.
     * @param enrollment Usage enrollment UUID.
     */
    issueUsageInvoice(storefront: string, enrollment: string, options?: StorefrontInvoiceOptions): Promise<IssueUsageResult>;
    /**
     * Schedule the invoice of a usage enrollment.
     * @param storefront Storefront slug.
     * @param enrollment Usage enrollment UUID.
     */
    scheduleUsageInvoice(storefront: string, enrollment: string, body: UsageInvoiceOptIn, options?: CompanyRequestOptions): Promise<UsageSchedule>;
    /**
     * Get the scheduled issuance of a usage enrollment.
     * @param storefront Storefront slug.
     * @param enrollment Usage enrollment UUID.
     */
    getUsageSchedule(storefront: string, enrollment: string, options?: CompanyRequestOptions): Promise<UsageSchedule>;
    /**
     * Cancel the scheduled issuance of a usage enrollment.
     * @param storefront Storefront slug.
     * @param enrollment Usage enrollment UUID.
     */
    cancelUsageSchedule(storefront: string, enrollment: string, options?: CompanyRequestOptions): Promise<UsageSchedule>;
    /**
     * Publish a usage tariff revision.
     * @param storefront Storefront slug.
     */
    publishUsageTariff(storefront: string, body: PublishUsageTariffRequest, options?: CompanyRequestOptions): Promise<UsageTariffRevision>;
    /** List usage tariff revisions. */
    listUsageTariffs(query: StorefrontUsagePageRequest, options?: CompanyRequestOptions): Promise<UsageTariffPage>;
    /**
     * Get a usage tariff revision.
     * @param storefront Storefront slug.
     * @param revision Tariff revision UUID.
     */
    getUsageTariff(storefront: string, revision: string, options?: CompanyRequestOptions): Promise<UsageTariffRevision>;
}
