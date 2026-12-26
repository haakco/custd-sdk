import type { IssueUsageResult, PartnerPayoutPage, SellerInvoiceList, StorefrontCreditNote, StorefrontMoney, StorefrontPartnerStatement, StorefrontPurchase, StorefrontQuote } from "./storefront.js";
/** Refuses money that is not an ISO currency with a whole number of minor units that fits int64. */
export declare function validateAmount<T extends {
    amount: StorefrontMoney;
}>(value: T): T;
export declare function validatePayoutPage(page: PartnerPayoutPage): PartnerPayoutPage;
export declare function validateInvoicePage(page: SellerInvoiceList): SellerInvoiceList;
export declare function validateCreditNote(note: StorefrontCreditNote): StorefrontCreditNote;
export declare function validateUsageInvoice(result: IssueUsageResult): IssueUsageResult;
export declare function validatePartnerStatement(statement: StorefrontPartnerStatement): StorefrontPartnerStatement;
export declare function validateQuote(quote: StorefrontQuote): StorefrontQuote;
export declare function validatePurchase(purchase: StorefrontPurchase): StorefrontPurchase;
