import { type AppRealtimeGrant, type AppRealtimeGrantRequest, type AppRealtimePublishBatch, type AppRealtimePublishResult, type AppRealtimeStatus } from "./admin-app-realtime.js";
import type { AppReleaseUploadedFile, AuthProjectBrandLogo, ClientReleaseUploadedFile } from "./admin-auth-project-calls.js";
import { AuthProjectCalls, type AuthProjectClientSyncReport, type AuthProjectDesiredStateRequest, type AuthProjectOperation, type AuthProjectStatus, type PrincipalImportRequest, type PrincipalImportResponse, type PrincipalImportRow } from "./admin-auth-project-calls.js";
import { type ApiRequester, type ApiResponder, type RequestOptions } from "./request.js";
/** Request to export rows as formula-safe RFC-4180 CSV. */
export type ProcessingCsvExportRequest = {
    filename?: string;
    columns: string[];
    rows: Record<string, unknown>[];
    neutralizeFormulas: boolean;
};
/** Exported CSV text and its response content type. */
export type ProcessingCsvExportResult = {
    contentType: string;
    csv: string;
};
export type ApplicationIdentityTraitValue = string | number | boolean | null | ApplicationIdentityTraitValue[] | {
    [name: string]: ApplicationIdentityTraitValue;
};
/**
 * One step of a realm provision, reported so a caller knows where it stopped.
 * The names match the service's ordering: the apply's implicit registration is
 * re-reconciled after the directory enable moves the authority revision.
 */
export type AuthProjectRealmStep = "apply" | "directory_enable" | "client_reconcile" | "status";
/**
 * One environment's realm setup: the state to apply and the directory to enable.
 * It carries no directory revision: the directory enable must name the revision
 * the apply produced, which the helper derives rather than trusting a caller.
 */
export type AuthProjectRealmProvisionRequest = {
    desiredStateRequest: AuthProjectDesiredStateRequest;
    directoryPoolId: string;
};
/**
 * What a realm provision wrote and, on failure, which step failed. Completed
 * steps are always kept so a caller can resume from `failedStep`.
 */
export type AuthProjectRealmProvisionReceipt = {
    projectId: string;
    environmentId: string;
    apply?: AuthProjectOperation;
    directory?: AuthProjectOperation;
    reconcile?: AuthProjectClientSyncReport;
    status?: AuthProjectStatus;
    /** Empty only when every step completed and the realm converged. */
    failedStep?: AuthProjectRealmStep;
};
/**
 * Raised when every step ran but the provider registrations are not known to
 * describe the environment's current configuration: the honest answer for a
 * provision that is not finished, rather than a success whose status is
 * visibly unreconciled.
 */
export declare class AuthProjectRealmNotConvergedError extends Error {
    readonly reconcileNote: string;
    constructor(reconcileNote: string);
}
/**
 * Raised when a realm provision stops early. It carries the failed step and the
 * receipt of every step that completed.
 */
export declare class AuthProjectRealmProvisionError extends Error {
    readonly failedStep: AuthProjectRealmStep;
    readonly receipt: AuthProjectRealmProvisionReceipt;
    readonly cause?: unknown;
    constructor(failedStep: AuthProjectRealmStep, receipt: AuthProjectRealmProvisionReceipt, cause?: unknown);
}
/**
 * AuthProjectAdminClient manages Custd projects, their environments, and the
 * application principals a directory holds inside an environment through
 * /api/v1/admin/auth-projects.
 *
 * Every call is a control-plane call that a machine credential may make only
 * when it names the platform user it acts for. Set `owningUserUuid` on the
 * call's RequestOptions and it is sent as X-Custd-Owning-User-UUID; Custd
 * validates the named user as a live member of the machine caller's own
 * company. A human administrator's own token subject is the actor and leaves
 * the option unset.
 */
export declare class AuthProjectAdminClient extends AuthProjectCalls {
    private readonly respond?;
    constructor(request: ApiRequester, respond?: ApiResponder | undefined);
    /** Export rows as RFC-4180 CSV with optional formula neutralization. */
    exportProcessingCsv(environmentId: string, organisationId: string, body: ProcessingCsvExportRequest, options?: RequestOptions): Promise<ProcessingCsvExportResult>;
    /** Import people, given as rows or as CSV text that `parsePrincipalImportCsv` reads. */
    importApplicationPrincipals(projectId: string, environmentId: string, people: PrincipalImportRequest | string, options?: RequestOptions): Promise<PrincipalImportResponse>;
    /**
     * Store one manifest file of a pending release as its raw bytes. The server
     * refuses bytes whose size or sha256 differ from the manifest.
     */
    uploadAppReleaseFile(projectId: string, environmentId: string, releaseId: string, filePath: string, bytes: Uint8Array, options?: RequestOptions): Promise<AppReleaseUploadedFile>;
    /**
     * Store one manifest file of a pending client release as its raw bytes, addressed by operating
     * system, architecture and file name. The server refuses bytes whose size or sha256 differ
     * from the manifest.
     */
    uploadClientReleaseFile(projectId: string, environmentId: string, releaseId: string, os: string, arch: string, name: string, bytes: Uint8Array, options?: RequestOptions): Promise<ClientReleaseUploadedFile>;
    /**
     * Publish a batch of channel revision changes for the app. Call it with the app's server
     * credential holding `apps.realtime.publish`. Applies a short default timeout when no `signal`
     * is passed so publishing never blocks an app write.
     */
    publishAppRealtimeChanges(environmentId: string, batch: AppRealtimePublishBatch, options?: RequestOptions): Promise<AppRealtimePublishResult>;
    /**
     * Mint a short-lived listen-only grant for up to 16 channels. Call it with the app's server
     * credential holding `apps.realtime.publish` and hand the grant to the client.
     */
    createAppRealtimeGrant(environmentId: string, request: AppRealtimeGrantRequest, options?: RequestOptions): Promise<AppRealtimeGrant>;
    /**
     * Read visible realtime live-update state for the app. Callable with an app server credential
     * holding `apps.realtime.publish` or by a signed-in member allowed to read the app.
     */
    getAppRealtimeStatus(environmentId: string, options?: RequestOptions): Promise<AppRealtimeStatus>;
    /** Upload or replace the realm's brand logo. The server checks the image format from its bytes. */
    setAuthProjectBrandLogo(projectId: string, environmentId: string, logo: Blob, filename?: string, options?: RequestOptions): Promise<AuthProjectBrandLogo>;
    /** Upload or replace the realm's browser-tab icon. A realm without one shows its logo. */
    setAuthProjectBrandFavicon(projectId: string, environmentId: string, favicon: Blob, filename?: string, options?: RequestOptions): Promise<AuthProjectBrandLogo>;
    /**
     * Set one environment's identity realm up through the public control plane in
     * the order the service requires, so a consumer does not have to sequence
     * separate calls itself. Each write advances the environment's authority
     * revision, so the order matters:
     *
     * 1. Apply the desired state (which also runs the client registration it implies).
     * 2. Enable the directory credential store, naming the revision the apply produced.
     *    The service compares that revision against the environment's current revision,
     *    so a caller-supplied revision would conflict on every fresh setup.
     * 3. Reconcile the environment's clients at the revision the directory enable
     *    produced, because the enable moved the revision past the observation the apply
     *    recorded and status reports a stale observation as unreconciled.
     * 4. Read status and refuse to report success while the provider is not known to
     *    hold the configured registrations.
     *
     * Each mutating step derives a stable key from the base `idempotencyKey` in
     * options, so retrying the whole call with the same base key resumes rather
     * than duplicating. The base must be 8 to 111 characters, so every derived key
     * stays within the service's 8 to 128 bound. On failure the thrown
     * {@link AuthProjectRealmProvisionError} carries `failedStep` and the receipt
     * of every step that completed, with the original error as its `cause`.
     */
    provisionRealm(projectId: string, environmentId: string, request: AuthProjectRealmProvisionRequest, options?: RequestOptions): Promise<AuthProjectRealmProvisionReceipt>;
}
/**
 * Parse a CSV string into `PrincipalImportRow[]`. Accepts camelCase or snake_case headers:
 * `email` (required), `firstName`/`first_name`, `lastName`/`last_name`, `passwordHash`/`password_hash`,
 * `organisationId`/`organisation_id`, `organisationSlug`/`organisation_slug`, `role`, `roles` (`;` or `|` separated).
 */
export declare function parsePrincipalImportCsv(csv: string): PrincipalImportRow[];
