import { type ApiRequester, type RequestOptions } from "./request.js";
/** Rls execute request. */
export type RlsExecuteRequest = {
    force?: boolean;
};
/** Rls execute response. */
export type RlsExecuteResponse = {
    plan_uuid: string;
    outcome: RlsExecuteOutcome;
    diff: RlsPolicyDiff[];
    rollback_sql: string;
    started_at: string;
    finished_at: string;
};
/** Rls execute response outcome. */
export type RlsExecuteOutcome = "attempted" | "success" | "failure";
/** Rls plan. */
export type RlsPlan = {
    plan_uuid: string;
    label: string;
    git_commit: string;
    catalog_version: string;
    catalog_digest: string;
    target_tables: string[];
    /** The catalogue's decision for every table when the plan was made. */
    expected_state: RlsExpectedTable[];
    reversible_sql_digest: string;
    created_at: string;
    expires_at: string;
    idempotency_key: string;
    actor_id: string;
};
/** Rls plan request. */
export type RlsPlanRequest = {
    label: string;
    git_commit: string;
    expires_in_seconds?: number;
};
/** Rls policy diff. */
export type RlsPolicyDiff = {
    table: string;
    desired: RlsPolicySpec;
    live: RlsPolicySpec;
    converged: boolean;
    drift?: string[];
};
/** Rls policy spec. */
export type RlsPolicySpec = {
    enabled: boolean;
    force: boolean;
    policy_name: string;
};
/** Rls proof response. */
export type RlsProof = {
    plan_uuid: string;
    diff: RlsPolicyDiff[];
    before: Record<string, RlsPolicySpec>;
    after: Record<string, RlsPolicySpec>;
    rollback_sql: string;
    attempted_at: string;
    completed_at: string;
};
/** Rls status. */
export type RlsStatus = {
    catalog_version: string;
    catalog_digest: string;
    tables: RlsTableDiff[];
};
/** Rls table decision. */
export type RlsExpectedTable = {
    classification: RlsExpectedTableClassification;
    table: string;
    /** Why the table is not tenant-enforced. */
    reason?: string;
};
/** Rls table decision classification. */
export type RlsExpectedTableClassification = "tenant_enforced" | "deferred_with_reason" | "operator_only" | "global_reference";
/** Rls table diff. */
export type RlsTableDiff = {
    table: string;
    classification: string;
    drift: boolean;
    desired?: RlsPolicySpec;
    live?: RlsPolicySpec;
    reason?: string;
};
/** Row-level security state and repair. */
export declare class RlsAdminClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** Create an RLS reconciliation plan. */
    createPlan(body: RlsPlanRequest, options?: RequestOptions): Promise<RlsPlan>;
    /** Execute an RLS reconciliation plan. */
    executePlan(planUuid: string, body: RlsExecuteRequest, options?: RequestOptions): Promise<RlsExecuteResponse>;
    /** Get an RLS reconciliation plan proof. */
    getPlanProof(planUuid: string, options?: RequestOptions): Promise<RlsProof>;
    /** Get RLS catalog status. */
    status(options?: RequestOptions): Promise<RlsStatus>;
}
