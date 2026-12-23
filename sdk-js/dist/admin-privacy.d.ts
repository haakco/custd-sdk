import { type ApiRequester, type RequestOptions } from "./request.js";
import type { AdminPrivacyRule } from "./shared-types.js";
/** Privacy consent list response. */
export type AdminPrivacyConsentList = {
    companySlug: string;
    subjectId: string;
    records: AdminPrivacyConsentRecord[];
};
/** Privacy consent record. */
export type AdminPrivacyConsentRecord = {
    subjectId: string;
    purpose: AdminPrivacyConsentPurpose;
    granted: boolean;
    source: string;
    recordedAt: string;
    expiresAt?: string;
    grantedAt?: string;
    revokedAt?: string;
};
/** Privacy consent record purpose. */
export type AdminPrivacyConsentPurpose = "analytics" | "product_improvement" | "marketing";
/** Privacy consent record request. */
export type AdminPrivacyConsentRecordRequest = {
    companySlug: string;
    subjectId: string;
    purpose: AdminPrivacyConsentPurpose;
    source: string;
    expiresAt?: string;
    /** Omitted means false. */
    granted?: boolean;
};
/** Privacy identifier list response. */
export type AdminPrivacyIdentifierMappingList = {
    companySlug: string;
    mappings: AdminPrivacyIdentifierMapping[];
};
/** Privacy identifier map request. */
export type AdminPrivacyIdentifierMapRequest = {
    externalId: string;
};
/** Privacy identifier mapping. */
export type AdminPrivacyIdentifierMapping = {
    identifierId: string;
    internalIdHash: string;
    internalIdHashPrefix: string;
    saltVersion: number;
    createdAt: string;
};
/** Privacy rules replace request. */
export type AdminPrivacyRuleUpdate = {
    companySlug: string;
    applyMode?: string;
    /** Omitted means false. */
    enabled?: boolean;
    rules?: AdminPrivacyRule[];
};
/** Privacy rules response. */
export type AdminPrivacyRulesResponse = {
    companySlug: string;
    applyMode: string;
    enabled: boolean;
    rules: AdminPrivacyRule[];
};
/** What `revokeConsent` asks for. */
export type AdminPrivacyConsentRevokeRequest = {
    /** Tenant override for system administrators. */
    companySlug?: string;
    /** Consent purpose. */
    purpose: AdminPrivacyConsentPurpose;
    /** Where the revocation came from, such as preference-center. */
    source: string;
};
/** Privacy rules, consent and identifiers. */
export declare class AdminPrivacyNamespace {
    private readonly request;
    constructor(request: ApiRequester);
    /** Record a consent grant or revocation. */
    recordConsent(body: AdminPrivacyConsentRecordRequest, options?: RequestOptions): Promise<AdminPrivacyConsentRecord>;
    /**
     * List a subject's consent records.
     * @param subjectId Subject identifier whose consents are being listed.
     */
    listConsent(subjectId: string, companySlug?: string, options?: RequestOptions): Promise<AdminPrivacyConsentList>;
    /**
     * Revoke a subject's consent for one purpose.
     * @param subjectId Subject identifier whose consent is being revoked.
     */
    revokeConsent(subjectId: string, query: AdminPrivacyConsentRevokeRequest, options?: RequestOptions): Promise<AdminPrivacyConsentRecord>;
    /** List a tenant's identifier mappings (truncated hash prefix only). */
    listIdentifierMappings(companySlug: string, options?: RequestOptions): Promise<AdminPrivacyIdentifierMappingList>;
    /** Hash an external identifier and store the mapping. */
    mapIdentifier(companySlug: string, body: AdminPrivacyIdentifierMapRequest, options?: RequestOptions): Promise<AdminPrivacyIdentifierMapping>;
    /** Get privacy rules. */
    getRules(companySlug?: string, options?: RequestOptions): Promise<AdminPrivacyRulesResponse>;
    /** Replace privacy rules. */
    setRules(body: AdminPrivacyRuleUpdate, options?: RequestOptions): Promise<AdminPrivacyRulesResponse>;
}
