/** Refuses money that is not an ISO currency with a whole number of minor units that fits int64. */
export function validateAmount(value) {
    validateMoney(value.amount);
    return value;
}
export function validatePayoutPage(page) {
    for (const payout of page.payouts)
        validateMoney(payout.amount);
    return page;
}
export function validateInvoicePage(page) {
    for (const invoice of page.invoices)
        validateTotals(invoice.totals);
    return page;
}
export function validateCreditNote(note) {
    validateTotals(note.totals);
    return note;
}
export function validateUsageInvoice(result) {
    validateUsageCertificate(result.usage);
    if (result.status === "invoice_issued")
        validateTotals(result.invoice.totals);
    return result;
}
export function validatePartnerStatement(statement) {
    for (const movement of statement.movements) {
        validateMoney(movement.partnerDelta);
        validateMoney(movement.sellerCutDelta);
        if (movement.earning) {
            for (const amount of Object.values(movement.earning))
                validateMoney(amount);
        }
    }
    return statement;
}
function validateUsageCertificate(usage) {
    const line = usage.line;
    const isCount = (value) => typeof value === "string" && /^(0|[1-9][0-9]{0,18})$/.test(value);
    if (!isCount(line.quantity) || line.windows.some((day) => !isCount(day.quantity) || !isCount(day.sourceWatermark))) {
        throw new Error("custd: invalid certified usage quantity");
    }
    validateMoney(line.netAmount);
    validateMoney(line.taxAmount);
    validateMoney(line.grossAmount);
}
function validateMoney(value) {
    if (typeof value?.currency !== "string" ||
        !/^[A-Z]{3}$/.test(value.currency) ||
        typeof value.amountMinor !== "string" ||
        !/^(0|-?[1-9][0-9]{0,18})$/.test(value.amountMinor)) {
        throw new Error("custd: invalid storefront money");
    }
    const amount = BigInt(value.amountMinor);
    if (amount < -9223372036854775808n || amount > 9223372036854775807n) {
        throw new Error("custd: storefront money overflows int64");
    }
}
function validateTotals(totals) {
    validateMoney(totals.netTotal);
    validateMoney(totals.taxTotal);
    validateMoney(totals.grossTotal);
}
export function validateQuote(quote) {
    validateTotals(quote.totals);
    for (const line of quote.lines) {
        validateMoney(line.netAmount);
        validateMoney(line.tax.amount);
        validateMoney(line.grossAmount);
    }
    return quote;
}
export function validatePurchase(purchase) {
    if (purchase.setOff)
        validateMoney(purchase.setOff.amount);
    if (purchase.usage)
        validateUsageCertificate(purchase.usage);
    validateTotals(purchase.totals);
    if (purchase.receipt) {
        validateMoney(purchase.receipt.amountReceived);
    }
    if (purchase.refund) {
        validateMoney(purchase.refund.amount);
    }
    if (purchase.creditNote) {
        validateTotals(purchase.creditNote.totals);
    }
    return purchase;
}
