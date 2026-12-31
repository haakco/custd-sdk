import { type ApiRequester, type RequestOptions } from "./request.js";
import type { CampaignEmailRenderResult, CampaignEmailRevision, DataSpaceEntitlementState, PrivacyErasure, PrivacyErasureSelector, StorageMeasurementState } from "./shared-types.js";
/** Campaign draft preview content. */
export type CampaignDraftPreviewContent = {
    subject: string;
    html: string;
    text: string;
};
/** Campaign draft preview result. */
export type CampaignDraftPreviewResult = {
    preview: CampaignDraftPreviewContent;
    publication: CampaignDraftPublication;
};
/** Campaign draft publication. */
export type CampaignDraftPublication = {
    revision: string;
    artifactJson: string;
};
/** Campaign draft source. */
export type CampaignDraftSource = {
    sourceFormat: string;
    markup: string;
    subject: string;
    previewText: string;
    text: string;
    variables: Record<string, string>;
};
/** Customer data retention. */
export type CustomerDataRetention = {
    state: CustomerDataRetentionState;
    keepUntilDeleted: boolean;
    maxAgeSeconds?: number;
};
/** Customer data retention request. */
export type CustomerDataRetentionRequest = {
    /** Keep the data until it is deleted. Omitted means false. */
    keepUntilDeleted?: boolean;
    /** Delete data older than this. Required unless keepUntilDeleted is true. */
    maxAgeSeconds?: number;
};
/** Customer data retention state. */
export type CustomerDataRetentionState = "set" | "not_set" | "mixed";
/** Data space. */
export type DataSpace = {
    slug: string;
    companyName: string;
    parentCompanySlug: string;
    enabled: boolean;
};
/** Data space create request. */
export type DataSpaceCreate = {
    slug: string;
    companyName: string;
};
/** Data space erasure. */
export type DataSpaceErasure = {
    requestUuid: string;
    dataSpaceSlug: string;
    parentCompanySlug: string;
    status: DataSpaceErasureStatus;
    requestedAt: string;
};
/** Data space erasure status. */
export type DataSpaceErasureStatus = "requested" | "erasing" | "completed" | "failed";
/** Data space list response. */
export type DataSpaceListResponse = {
    dataSpaces: DataSpace[];
    entitlement: DataSpaceEntitlementState;
};
/** Data space privacy erasure request. */
export type DataSpacePrivacyErasureRequest = {
    selector: PrivacyErasureSelector;
    reason: string;
    /** Omitted means false. */
    forceNow?: boolean;
    /** Your own ID; repeating it returns the same erasure. */
    redactionId?: string;
};
/** Data space signing status. */
export type DataSpaceSigningStatus = {
    dataSpaceSlug: string;
    parentCompanySlug: string;
    state: DataSpaceSigningState;
    producers: SigningProducerStatus[];
    erasedAt?: string;
};
/** Data space signing status state. */
export type DataSpaceSigningState = "active" | "revoked" | "erased";
/** Data space site adoption. */
export type DataSpaceSiteAdoption = {
    siteUuid: string;
    dataSpaceSlug: string;
    parentCompanySlug: string;
    status: DataSpaceSiteAdoptionStatus;
    movedRecords: number;
    credentialClientIds: string[];
};
/** Data space site adoption status. */
export type DataSpaceSiteAdoptionStatus = "adopted" | "already_adopted";
/** Data space site check. */
export type DataSpaceSiteCheck = {
    companySlug: string;
    siteUuid: string;
    domainUuid: string;
    host: string;
    addressKind: DataSpaceSiteCheckAddressKind;
    checkMode: DataSpaceSiteCheckCheckMode;
    uptimeStatus: DataSpaceSiteCheckUptimeStatus;
    checkedPath?: string;
    openIncidentStartedAt?: string;
    statusCode?: number;
    tlsLastCheckedAt?: string;
    tlsLastFailure?: string;
    tlsValidTo?: string;
};
/** Data space site check address kind. */
export type DataSpaceSiteCheckAddressKind = "canonical" | "temporary";
/** Data space site check check mode. */
export type DataSpaceSiteCheckCheckMode = "paused" | "uptime" | "warm";
/** Data space site check list. */
export type DataSpaceSiteCheckList = {
    parentCompanySlug: string;
    domains: DataSpaceSiteCheck[];
    nextCursor?: string;
};
/** Data space site check uptime status. */
export type DataSpaceSiteCheckUptimeStatus = "unknown" | "up" | "failing" | "down" | "paused";
/** Data space usage row. */
export type DataSpaceUsageRow = {
    slug: string;
    companyName: string;
    enabled: boolean;
    retainedLogicalBytes: number;
    retainedEventCount: number;
    measurementState: StorageMeasurementState;
    /** When retained usage was last measured. Left out before the first time. */
    measuredAt?: string;
    revokedAt?: string;
};
/** Data space usage summary. */
export type DataSpaceUsageSummary = {
    parentCompanySlug: string;
    retainedLogicalBytes: number;
    retainedEventCount: number;
    measurementState: StorageMeasurementState;
    dataSpaceCount: number;
    dataSpaces: DataSpaceUsageRow[];
    /** When retained usage was last measured. Left out before the first time. */
    measuredAt?: string;
};
/** Hosting connection set request. */
export type SendingConnectionRequest = {
    /** At most 320 characters. */
    from: string;
    /** At most 4096 characters. Secret: never log it. */
    token: string;
};
/** Preview owned campaign email draft request. */
export type PreviewOwnedCampaignEmailDraftRequest = {
    ownerSubject: string;
    source: CampaignDraftSource;
    values: Record<string, string>;
};
/** Preview owned campaign email revision request. */
export type PreviewOwnedCampaignEmailRevisionRequest = {
    ownerSubject: string;
    slots: Record<string, string>;
};
/** Publish owned campaign email revision request. */
export type PublishOwnedCampaignEmailRevisionRequest = {
    revision: string;
    /** At most 600000 characters. */
    artifactJson: string;
    ownerSubject: string;
};
/** Mail stream the connection sends. */
export type SendingStream = "campaign" | "transactional";
/** Signing producer status. */
export type SigningProducerStatus = {
    clientId: string;
    state: SigningProducerState;
    keyFingerprints: string[];
    refusals: SigningRefusalCounts;
};
/** Signing producer status state. */
export type SigningProducerState = "ready" | "awaiting_keys" | "cancelled";
/** Signing refusal counts. */
export type SigningRefusalCounts = {
    bindingNotReady: number;
    bindingCancelled: number;
    invalidSignature: number;
    lastRefusedAt?: string;
};
/** What `siteChecks` asks for. */
export type ListDataSpaceSiteChecksQuery = {
    /** Platform administrator only: parent company to act for. */
    parentCompanySlug?: string;
    /** nextCursor from the previous page. */
    cursor?: string;
    /** Max verified domains per page (default 1000). 1 to 1000. Default 1000. */
    limit?: number;
};
/** Data spaces of a parent company. */
export declare class ProvisioningDataSpaceNamespace {
    private readonly request;
    constructor(request: ApiRequester);
    /**
     * Create a data space.
     * @param parentCompanySlug Platform administrator only: parent company to act for.
     */
    create(body: DataSpaceCreate, parentCompanySlug?: string, options?: RequestOptions): Promise<DataSpace>;
    /**
     * List data spaces.
     * @param parentCompanySlug Platform administrator only: parent company to act for.
     */
    list(parentCompanySlug?: string, options?: RequestOptions): Promise<DataSpaceListResponse>;
    /** List site checks across owned data spaces. */
    siteChecks(query?: ListDataSpaceSiteChecksQuery, options?: RequestOptions): Promise<DataSpaceSiteCheckList>;
    /**
     * Get data space usage.
     * @param parentCompanySlug Platform administrator only: parent company to act for.
     */
    usage(parentCompanySlug?: string, options?: RequestOptions): Promise<DataSpaceUsageSummary>;
    /**
     * Revoke a data space.
     * @param slug Data space slug.
     * @param parentCompanySlug Platform administrator only: parent company to act for.
     */
    revoke(slug: string, parentCompanySlug?: string, options?: RequestOptions): Promise<void>;
    /**
     * Erase a data space.
     * @param slug Data space slug (child company).
     * @param parentCompanySlug Platform administrator only: parent company to act for.
     */
    erase(slug: string, parentCompanySlug?: string, options?: RequestOptions): Promise<DataSpaceErasure>;
    /**
     * Get a data space erasure.
     * @param slug Data space slug (child company).
     * @param parentCompanySlug Platform administrator only: parent company to act for.
     */
    getErasure(slug: string, parentCompanySlug?: string, options?: RequestOptions): Promise<DataSpaceErasure>;
    /**
     * Erase one person's data from a data space.
     * @param slug Data space slug (child company).
     * @param parentCompanySlug Platform administrator only: parent company to act for.
     */
    createPrivacyErasure(slug: string, body: DataSpacePrivacyErasureRequest, parentCompanySlug?: string, options?: RequestOptions): Promise<PrivacyErasure>;
    /**
     * Get a person's erasure from a data space.
     * @param slug Data space slug (child company).
     * @param requestUuid Privacy erasure request UUID.
     * @param parentCompanySlug Platform administrator only: parent company to act for.
     */
    getPrivacyErasure(slug: string, requestUuid: string, parentCompanySlug?: string, options?: RequestOptions): Promise<PrivacyErasure>;
    /**
     * Get how long a data space keeps customer data.
     * @param slug Data space slug (child company).
     * @param parentCompanySlug Platform administrator only: parent company to act for.
     */
    getRetention(slug: string, parentCompanySlug?: string, options?: RequestOptions): Promise<CustomerDataRetention>;
    /**
     * Set how long a data space keeps customer data.
     * @param slug Data space slug (child company).
     * @param parentCompanySlug Platform administrator only: parent company to act for.
     */
    setRetention(slug: string, body: CustomerDataRetentionRequest, parentCompanySlug?: string, options?: RequestOptions): Promise<CustomerDataRetention>;
    /**
     * Get a data space's signing status.
     * @param slug Data space slug (child company).
     * @param parentCompanySlug Platform administrator only: parent company to act for.
     */
    getSigningStatus(slug: string, parentCompanySlug?: string, options?: RequestOptions): Promise<DataSpaceSigningStatus>;
    /**
     * Move a parent's Site into its data space.
     * @param slug Data space slug (child company).
     * @param siteUuid UUID of a Site the parent holds.
     * @param parentCompanySlug Platform administrator only: parent company to act for.
     */
    adoptSite(slug: string, siteUuid: string, parentCompanySlug?: string, options?: RequestOptions): Promise<DataSpaceSiteAdoption>;
    /**
     * Preview an MJML email draft in an owned data space.
     * @param slug Active data space owned by the preview broker.
     */
    previewOwnedCampaignEmailDraft(slug: string, body: PreviewOwnedCampaignEmailDraftRequest, options?: RequestOptions): Promise<CampaignDraftPreviewResult>;
    /**
     * Publish a campaign revision in an owned data space.
     * @param slug Active data space owned by the publishing broker.
     */
    publishOwnedCampaignEmailRevision(slug: string, body: PublishOwnedCampaignEmailRevisionRequest, options?: RequestOptions): Promise<CampaignEmailRevision>;
    /**
     * Preview a published campaign revision in an owned data space.
     * @param slug Active data space owned by the preview broker.
     * @param revision Exact published revision digest.
     */
    previewOwnedCampaignEmailRevision(slug: string, revision: string, body: PreviewOwnedCampaignEmailRevisionRequest, options?: RequestOptions): Promise<CampaignEmailRenderResult>;
    /**
     * Connect an owned data space to its email sending.
     * @param stream Mail stream the connection sends.
     */
    setSendingConnection(companySlug: string, stream: SendingStream, body: SendingConnectionRequest, options?: RequestOptions): Promise<void>;
    /**
     * Disconnect an owned data space from its email sending.
     * @param stream Mail stream the connection sends.
     */
    removeSendingConnection(companySlug: string, stream: SendingStream, options?: RequestOptions): Promise<void>;
}
