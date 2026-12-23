package custd

const (
	AccountingProcessorFees     = "provider_fee_evidence_missing"
	AccountingNetDeposits       = "provider_net_deposit_evidence_missing"
	AccountingSettlementBatches = "provider_settlement_batch_reference_missing"
)

const (
	AccountingKindInvoice        = "invoice"
	AccountingKindCreditNote     = "credit_note"
	AccountingKindPayment        = "payment_allocation"
	AccountingKindRefund         = "refund"
	AccountingKindPartner        = "partner_movement"
	AccountingKindPayout         = "partner_payout"
	AccountingKindSetOff         = "partner_setoff"
	AccountingKindSetOffReversal = "partner_setoff_reversal"
	AccountingKindProductGap     = "partner_product_projection_gap"
	AccountingKindReferralGap    = "partner_referral_projection_gap"
)

const (
	AccountingProviderReceiptTime = "provider_received_at"
	AccountingRecordedReceiptDate = "recorded_received_date"
	AccountingVerificationDate    = "verification_date"
)

const (
	AccountingProductFee  = "product_fee"
	AccountingReferralFee = "referral_fee"
)
