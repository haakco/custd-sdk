import type { StorefrontInvoiceStatus, StorefrontMoney, StorefrontQuoteLine, StorefrontTotals } from "./storefront.js";
export type UsageMeter = {
    slug: string;
    version: number;
    unit: string;
};
export type PublishUsageTariffRequest = {
    tariffRevisionUuid: string;
    productUuid: string;
    description: string;
    meter: UsageMeter;
    effectiveFrom: string;
    effectiveTo?: string;
    rate: {
        currency: string;
        majorAmount: string;
        perUnits: string;
    };
    tax: {
        label: string;
        rate: string;
    };
};
export type UsageTariffRevision = PublishUsageTariffRequest & {
    sellerCompanyUuid: string;
    appUuid: string;
};
export type EnrollUsageRequest = {
    tariffRevisionUuid: string;
    dataSpaceCompanyUuid?: string;
    periodStart: string;
    closeNotBefore: string;
};
export type UsageEnrollment = {
    enrollmentUuid: string;
};
export type StorefrontUsagePageRequest = {
    storefront: string;
    before?: string;
};
export type UsageTariffPage = {
    tariffs: UsageTariffRevision[];
    nextBefore?: string;
};
export type UsageEnrollmentItem = EnrollUsageRequest & UsageEnrollment & {
    tariffDescription: string;
    status: "awaiting_cutoff" | "awaiting_closure" | "certified" | "invoice_issued";
    closedAt?: string;
    invoiceUuid?: string;
};
export type UsageEnrollmentPage = {
    canSchedule: boolean;
    enrollments: UsageEnrollmentItem[];
    nextBefore?: string;
};
export type UsagePeriod = {
    start: string;
    endExclusive: string;
};
export type UsageWindowEvidence = {
    period: UsagePeriod;
    quantity: string;
    state: "final" | "corrected" | "certified";
    sourceWatermark: string;
    correctionGeneration: number;
    calculationVersion: number;
};
export type UsagePricedLine = {
    scope: {
        sellerCompanyUuid: string;
        appUuid: string;
        buyerCompanyUuid: string;
    };
    period: UsagePeriod;
    source: {
        accountCompanyUuid: string;
        dataSpaceCompanyUuid?: string;
        meter: UsageMeter;
    };
    tariff: UsageTariffRevision;
    quantity: string;
    rounding: string;
    windows: UsageWindowEvidence[];
    netAmount: StorefrontMoney;
    taxAmount: StorefrontMoney;
    grossAmount: StorefrontMoney;
};
export type UsageCertificate = {
    enrollmentUuid: string;
    closedAt: string;
    line: UsagePricedLine;
};
export type UsageIssuedInvoice = {
    invoiceUuid: string;
    invoiceNumber: string;
    status: StorefrontInvoiceStatus;
    issuedAt: string;
    totals: StorefrontTotals;
    lines: StorefrontQuoteLine[];
    /** Exactly one of `buyerUserUuid` and `buyerClientId` names who issued the invoice for the buyer. */
    buyerUserUuid?: string;
    buyerClientId?: string;
};
export type IssueUsageResult = {
    status: "invoice_issued";
    invoice: UsageIssuedInvoice;
    usage: UsageCertificate;
} | {
    status: "no_amount_due";
    usage: UsageCertificate;
};
export type UsageScheduleState = "scheduled" | "cancelled" | "invoice_issued" | "no_amount_due" | "review_required";
export type InvoiceNotice = {
    status: "pending" | "queued" | "sent" | "failed" | "unknown" | "seller_unavailable" | "review_required";
    reason?: "invalid_document" | "payload_mismatch";
};
/** The authority under which a company was opted in to scheduled issuance. */
export type UsageConsentBasis = "company_member" | "superadmin" | "platform_operator";
export type UsageSchedule = {
    invoiceNotice?: InvoiceNotice;
    enrollmentUuid: string;
    state: UsageScheduleState;
    consentedAt: string;
    attempts: number;
    nextAttemptAt?: string;
    completedAt?: string;
    invoiceUuid?: string;
    reason?: "coverage_pending" | "billing_unavailable" | "contact_unavailable" | "support_automation_off";
    consentBasis?: UsageConsentBasis;
    /** Exactly one of `consentedByUserUuid` and `consentedByClientId` names who opted the company in. */
    consentedByUserUuid?: string;
    consentedByClientId?: string;
};
export type UsageInvoiceOptIn = {
    invoiceOnlyAttested: boolean;
    /** Required from platform staff acting for a company, and refused from its own members. */
    buyerEmail?: string;
};
