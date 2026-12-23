import type { ClientSetupOAuthPurposeProfile } from "./admin-client-setup-calls.js";
import { type OffboardingDownloadResponse, type OffboardingDownloadStream } from "./admin-offboarding.js";
import type { OffboardingExportResponse, OffboardingPreviewResponse, OffboardingReceiptResponse, OffboardingRequest } from "./admin-offboarding-calls.js";
import type { ApiRequester, RequestOptions } from "./request.js";
import { type RuntimeReadinessOptions, type RuntimeReadinessResult } from "./runtime-readiness.js";
export type BackendLifecycleDownloader = (path: string, options?: RequestOptions) => Promise<OffboardingDownloadStream>;
export type OneTimeCredentialSecret = {
    tenantSlug: string;
    clientId: string;
    purposeProfile: ClientSetupOAuthPurposeProfile;
    clientSecret: string;
};
export type PersistOneTimeCredentialSecret = (credential: OneTimeCredentialSecret) => void | Promise<void>;
export type RotateCredentialOptions = RequestOptions & {
    tenantSlug: string;
    clientId: string;
    purposeProfile: ClientSetupOAuthPurposeProfile;
    persistSecret: PersistOneTimeCredentialSecret;
};
export type RotateCredentialResult = {
    tenantSlug: string;
    clientId: string;
    purposeProfile: ClientSetupOAuthPurposeProfile;
    secretPersisted: true;
};
export type ZeroStateReconciliationResult = {
    zero: boolean;
    remaining?: readonly string[];
};
export type VerifyZeroState = (input: {
    tenantSlug: string;
    requestUuid: string;
    receipt: OffboardingReceiptResponse;
}) => ZeroStateReconciliationResult | Promise<ZeroStateReconciliationResult>;
export type ExportDeliveryVerificationResult = {
    verified: boolean;
    evidence?: string;
};
export type ReceiveAndVerifyOffboardingExport = (input: {
    tenantSlug: string;
    requestUuid: string;
    download: OffboardingDownloadResponse;
    export?: OffboardingExportResponse;
}) => ExportDeliveryVerificationResult | Promise<ExportDeliveryVerificationResult>;
export type PersistOffboardingExport = (input: {
    tenantSlug: string;
    requestUuid: string;
    bytes: Uint8Array;
    checksumSha256: string;
}) => string | undefined | Promise<string | undefined>;
export type VerifiedExportReceiverOptions = {
    persist: PersistOffboardingExport;
};
export declare function createVerifiedOffboardingExportReceiver(options: VerifiedExportReceiverOptions): ReceiveAndVerifyOffboardingExport;
export type ZeroStateReconciliationOptions = {
    tenantSlug: string;
    requestUuid: string;
    receipt: OffboardingReceiptResponse;
    verifyZeroState: VerifyZeroState;
};
export type CompleteOffboardingOptions = RequestOptions & {
    tenantSlug: string;
    requestUuid: string;
    receiveAndVerifyExport: ReceiveAndVerifyOffboardingExport;
    verifyZeroState: VerifyZeroState;
};
export type CompleteOffboardingResult = {
    tenantSlug: string;
    requestUuid: string;
    preview?: OffboardingPreviewResponse;
    export?: OffboardingExportResponse;
    download: OffboardingDownloadResponse;
    exportDelivery: ExportDeliveryVerificationResult;
    acknowledgement: OffboardingRequest;
    execution: OffboardingReceiptResponse;
    receipt: OffboardingReceiptResponse;
    zeroState: ZeroStateReconciliationResult;
};
export declare class BackendLifecycleClient {
    private readonly offboarding;
    private readonly oauthClients;
    constructor(request: ApiRequester, offboardingDownload: BackendLifecycleDownloader);
    rotateCredential(options: RotateCredentialOptions): Promise<RotateCredentialResult>;
    verifyReadiness(options: RuntimeReadinessOptions): Promise<RuntimeReadinessResult>;
    reconcileZeroState(options: ZeroStateReconciliationOptions): Promise<ZeroStateReconciliationResult>;
    completeOffboarding(options: CompleteOffboardingOptions): Promise<CompleteOffboardingResult>;
}
