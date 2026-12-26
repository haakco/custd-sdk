import { type ApiRequester, type RequestOptions } from "./request.js";
import type { CanonicalUnit } from "./shared-types.js";
/** Accounting evidence. */
export type AccountingEvidence = {
    kind: AccountingEvidenceKind;
    unit: CanonicalUnit;
    id: string;
    tenantKey: string;
    actor: string;
    reason: string;
    observedAt: string;
    effectiveAt: string;
    auditCorrelationId: string;
    balance?: number;
    delta?: number;
    quantity?: number;
    supersedesId?: string;
    targetId?: string;
    targetKind?: AccountingEvidenceKind;
};
/** Accounting evidence create request. */
export type AccountingEvidenceCreateRequest = {
    id: string;
    kind: AccountingEvidenceKind;
    reason: string;
    auditCorrelationId: string;
    observedAt: string;
    effectiveAt: string;
    unit: CanonicalUnit;
    balance?: number;
    delta?: number;
    quantity?: number;
    supersedesId?: string;
    targetId?: string;
    targetKind?: AccountingEvidenceKind;
};
/** Accounting evidence create request kind. */
export type AccountingEvidenceKind = "purchase" | "balance" | "correction";
/** Accounting evidence list response. */
export type AccountingEvidenceListResponse = {
    evidence: AccountingEvidence[];
};
/** Accounting evidence response. */
export type AccountingEvidenceResponse = {
    evidence: AccountingEvidence;
};
/** What `list` asks for. */
export type AccountingEvidenceListQuery = {
    asOf?: string;
    /** 1 to 10000. */
    limit?: number;
};
/** Accounting evidence. */
export declare class AccountingEvidenceAdminClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** Append tenant accounting evidence. */
    create(body: AccountingEvidenceCreateRequest, options?: RequestOptions): Promise<AccountingEvidenceResponse>;
    /** List tenant accounting evidence. */
    list(query?: AccountingEvidenceListQuery, options?: RequestOptions): Promise<AccountingEvidenceListResponse>;
}
