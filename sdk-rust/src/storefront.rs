//! The states and reasons a storefront answers with, and the check on its amounts of money.
use serde::{Deserialize, Serialize};

use crate::StorefrontMoney;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum InvoiceNoticeStatus {
    #[serde(rename = "pending")]
    Pending,
    #[serde(rename = "queued")]
    Queued,
    #[serde(rename = "sent")]
    Sent,
    #[serde(rename = "failed")]
    Failed,
    #[serde(rename = "unknown")]
    Unknown,
    #[serde(rename = "seller_unavailable")]
    SellerUnavailable,
    #[serde(rename = "review_required")]
    ReviewRequired,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum InvoiceNoticeReason {
    #[serde(rename = "invalid_document")]
    InvalidDocument,
    #[serde(rename = "payload_mismatch")]
    PayloadMismatch,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum UsageScheduleState {
    #[serde(rename = "scheduled")]
    Scheduled,
    #[serde(rename = "cancelled")]
    Cancelled,
    #[serde(rename = "invoice_issued")]
    InvoiceIssued,
    #[serde(rename = "no_amount_due")]
    NoAmountDue,
    #[serde(rename = "review_required")]
    ReviewRequired,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum AccountingRecordKind {
    #[serde(rename = "invoice")]
    Invoice,
    #[serde(rename = "credit_note")]
    CreditNote,
    #[serde(rename = "payment_allocation")]
    PaymentAllocation,
    #[serde(rename = "refund")]
    Refund,
    #[serde(rename = "partner_movement")]
    PartnerMovement,
    #[serde(rename = "partner_payout")]
    PartnerPayout,
    #[serde(rename = "partner_setoff")]
    PartnerSetoff,
    #[serde(rename = "partner_setoff_reversal")]
    PartnerSetoffReversal,
    #[serde(rename = "partner_product_projection_gap")]
    PartnerProductProjectionGap,
    #[serde(rename = "partner_referral_projection_gap")]
    PartnerReferralProjectionGap,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum AccountingPostingBasis {
    #[serde(rename = "provider_received_at")]
    ProviderReceivedAt,
    #[serde(rename = "recorded_received_date")]
    RecordedReceivedDate,
    #[serde(rename = "verification_date")]
    VerificationDate,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum AccountingFeeKind {
    #[serde(rename = "product_fee")]
    ProductFee,
    #[serde(rename = "referral_fee")]
    ReferralFee,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum AccountingGap {
    #[serde(rename = "provider_fee_evidence_missing")]
    ProviderFeeEvidenceMissing,
    #[serde(rename = "provider_net_deposit_evidence_missing")]
    ProviderNetDepositEvidenceMissing,
    #[serde(rename = "provider_settlement_batch_reference_missing")]
    ProviderSettlementBatchReferenceMissing,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum ReferralReviewEventType {
    #[serde(rename = "billing.payment.settled")]
    BillingPaymentSettled,
    #[serde(rename = "billing.payment.refunded")]
    BillingPaymentRefunded,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum PartnerSettlementMode {
    #[serde(rename = "payout")]
    Payout,
    #[serde(rename = "set_off")]
    SetOff,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum PartnerTaxStatus {
    #[serde(rename = "registered")]
    Registered,
    #[serde(rename = "not_registered")]
    NotRegistered,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum StorefrontInvoiceStatus {
    #[serde(rename = "open")]
    Open,
    #[serde(rename = "paid")]
    Paid,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum StorefrontPaymentStatus {
    #[serde(rename = "pending")]
    Pending,
    #[serde(rename = "settled")]
    Settled,
    #[serde(rename = "failed")]
    Failed,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum StorefrontCheckoutState {
    #[serde(rename = "creating")]
    Creating,
    #[serde(rename = "ready")]
    Ready,
    #[serde(rename = "review_required")]
    ReviewRequired,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum ReferralRetryStatus {
    #[serde(rename = "blocked")]
    Blocked,
    #[serde(rename = "requeued")]
    Requeued,
    #[serde(rename = "no_review_to_retry")]
    NoReviewToRetry,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum UsageIssuanceStatus {
    #[serde(rename = "invoice_issued")]
    InvoiceIssued,
    #[serde(rename = "no_amount_due")]
    NoAmountDue,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct StorefrontMoneyRecord {
    currency: String,
    amount_minor: String,
}

impl TryFrom<StorefrontMoneyRecord> for StorefrontMoney {
    type Error = &'static str;

    fn try_from(value: StorefrontMoneyRecord) -> std::result::Result<Self, Self::Error> {
        if value.currency.len() != 3 || !value.currency.bytes().all(|c| c.is_ascii_uppercase()) {
            return Err("invalid storefront money currency");
        }
        let amount = value
            .amount_minor
            .parse::<i64>()
            .map_err(|_| "invalid storefront minor-unit count")?;
        if amount.to_string() != value.amount_minor {
            return Err("invalid storefront minor-unit count");
        }
        Ok(Self {
            currency: value.currency,
            amount_minor: value.amount_minor,
        })
    }
}

#[cfg(test)]
mod tests {
    use crate::StorefrontPurchase;

    #[test]
    fn purchase_keeps_exact_minor_units() {
        let fixture = include_str!("../../contract-fixtures/storefront-purchase.json");
        let purchase: StorefrontPurchase = serde_json::from_str(fixture).unwrap();
        assert_eq!(purchase.totals.gross_total.amount_minor, "9007199254740993");
        assert_eq!(purchase.payment_status.as_deref(), Some("pending"));

        let invalid = fixture.replace("9007199254740993", "09007199254740993");
        assert!(serde_json::from_str::<StorefrontPurchase>(&invalid).is_err());
    }
}
