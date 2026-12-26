import { type ApiRequester, type RequestOptions } from "./request.js";
/** Impersonation session. */
export type ImpersonationSession = {
    sessionUuid: string;
    companySlug: string;
    targetUserUuid: string;
    reason: string;
    consentState: string;
    startedAt: string;
    expiresAt: string;
    stoppedAt: string | null;
    stopReason?: string;
    targetUserEmail?: string;
};
/** Impersonation session create request. */
export type ImpersonationSessionCreateRequest = {
    companySlug: string;
    targetUserUuid: string;
    reason: string;
    expiresAt: string;
};
/** Impersonation session end. */
export type ImpersonationSessionEnded = {
    sessionUuid: string;
    state: ImpersonationSessionEndedState;
};
/** Impersonation session end state. */
export type ImpersonationSessionEndedState = "stopped" | "terminated";
/** Impersonation session list response. */
export type ImpersonationSessionListResponse = {
    sessions: ImpersonationSession[];
};
/** Support sessions that act as another user. */
export declare class ImpersonationAdminClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** Start impersonation session. */
    start(body: ImpersonationSessionCreateRequest, options?: RequestOptions): Promise<ImpersonationSession>;
    /** List impersonation sessions. */
    list(options?: RequestOptions): Promise<ImpersonationSessionListResponse>;
    /**
     * Stop impersonation session.
     * @param impersonationSessionUuid Impersonation session UUID.
     */
    stop(impersonationSessionUuid: string, options?: RequestOptions): Promise<ImpersonationSessionEnded>;
    /**
     * Terminate impersonation session.
     * @param impersonationSessionUuid Impersonation session UUID.
     */
    terminate(impersonationSessionUuid: string, options?: RequestOptions): Promise<ImpersonationSessionEnded>;
}
