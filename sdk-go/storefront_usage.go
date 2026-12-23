package custd

const (
	UsageInvoiceIssued = "invoice_issued"
	UsageNoAmountDue   = "no_amount_due"
)

const (
	UsageScheduled      = "scheduled"
	UsageCancelled      = "cancelled"
	UsageScheduleIssued = "invoice_issued"
	UsageScheduleZero   = "no_amount_due"
	UsageScheduleReview = "review_required"
)

const (
	InvoiceNoticePending           = "pending"
	InvoiceNoticeQueued            = "queued"
	InvoiceNoticeSent              = "sent"
	InvoiceNoticeFailed            = "failed"
	InvoiceNoticeUnknown           = "unknown"
	InvoiceNoticeSellerUnavailable = "seller_unavailable"
	InvoiceNoticeReviewRequired    = "review_required"
)

const (
	InvoiceNoticeInvalidDocument = "invalid_document"
	InvoiceNoticePayloadMismatch = "payload_mismatch"
)
