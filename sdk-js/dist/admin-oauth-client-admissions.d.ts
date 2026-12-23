import { type ApiRequester, type RequestOptions } from "./request.js";
/** O auth client admission. */
export type OAuthClientAdmission = {
    admissionUuid: string;
    companyUuid: string;
    clientId: string;
    requestedSecurityRevision: string;
    requestedGrants: OAuthClientAdmissionGrant[];
    approvedGrants: OAuthClientAdmissionGrant[];
    revision: number;
    approvedAt?: string;
    approvedSecurityRevision?: string;
    revokedAt?: string;
};
/** O auth client admission approve request. */
export type OAuthClientAdmissionApproveRequest = {
    companySlug: string;
    clientId: string;
    expectedRevision: number;
    securityRevision: string;
    grants: OAuthClientAdmissionGrant[];
};
/** O auth client admission grant. */
export type OAuthClientAdmissionGrant = {
    resourceUri: string;
    scopes: string[];
};
/** O auth client admission list response. */
export type OAuthClientAdmissionListResponse = {
    admissions: OAuthClientAdmission[];
};
/** O auth client admission metadata. */
export type OAuthClientAdmissionMetadata = {
    clientName: string;
    redirectUris: string[];
    securityRevision: string;
    expiresAt: string;
};
/** O auth client admission mutation response. */
export type OAuthClientAdmissionMutationResponse = {
    admission: OAuthClientAdmission;
};
/** O auth client admission review request. */
export type OAuthClientAdmissionReviewRequest = {
    companySlug: string;
};
/** O auth client admission review response. */
export type OAuthClientAdmissionReviewResponse = {
    admission: OAuthClientAdmission;
    metadata: OAuthClientAdmissionMetadata;
};
/** O auth client admission revoke request. */
export type OAuthClientAdmissionRevokeRequest = {
    companySlug: string;
    expectedRevision: number;
};
/** Reviews and approves OAuth clients that registered themselves. */
export declare class OAuthClientAdmissionAdminClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** List external application admissions. */
    list(companySlug: string, options?: RequestOptions): Promise<OAuthClientAdmissionListResponse>;
    /**
     * Approve reviewed external application access.
     * @param admissionUuid Company-owned admission UUID.
     */
    approve(admissionUuid: string, body: OAuthClientAdmissionApproveRequest, options?: RequestOptions): Promise<OAuthClientAdmissionMutationResponse>;
    /**
     * Review external application access.
     * @param admissionUuid Company-owned admission UUID.
     */
    review(admissionUuid: string, body: OAuthClientAdmissionReviewRequest, options?: RequestOptions): Promise<OAuthClientAdmissionReviewResponse>;
    /**
     * Revoke external application access.
     * @param admissionUuid Company-owned admission UUID.
     */
    revoke(admissionUuid: string, body: OAuthClientAdmissionRevokeRequest, options?: RequestOptions): Promise<OAuthClientAdmissionMutationResponse>;
}
