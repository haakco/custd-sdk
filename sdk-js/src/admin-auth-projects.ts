import {
  APP_REALTIME_PUBLISH_DEFAULT_TIMEOUT_MS,
  type AppRealtimeGrant,
  type AppRealtimeGrantRequest,
  type AppRealtimePublishBatch,
  type AppRealtimePublishResult,
  type AppRealtimeStatus,
} from "./admin-app-realtime.js";
import type {
  AppReleaseUploadedFile,
  AuthProjectBrandLogo,
  ClientReleaseUploadedFile,
} from "./admin-auth-project-calls.js";
import {
  AuthProjectCalls,
  type AuthProjectClientSyncReport,
  type AuthProjectDesiredStateRequest,
  type AuthProjectOperation,
  type AuthProjectStatus,
  type PrincipalImportRequest,
  type PrincipalImportResponse,
  type PrincipalImportRow,
} from "./admin-auth-project-calls.js";
import { type ApiRequester, type ApiResponder, apiPath, type RequestOptions } from "./request.js";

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

export type ApplicationIdentityTraitValue =
  | string
  | number
  | boolean
  | null
  | ApplicationIdentityTraitValue[]
  | { [name: string]: ApplicationIdentityTraitValue };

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
export class AuthProjectRealmNotConvergedError extends Error {
  constructor(readonly reconcileNote: string) {
    super(`custd: auth-project realm did not converge${reconcileNote ? `: ${reconcileNote}` : ""}`);
    this.name = "AuthProjectRealmNotConvergedError";
  }
}

/**
 * Raised when a realm provision stops early. It carries the failed step and the
 * receipt of every step that completed.
 */
export class AuthProjectRealmProvisionError extends Error {
  readonly cause?: unknown;

  constructor(
    readonly failedStep: AuthProjectRealmStep,
    readonly receipt: AuthProjectRealmProvisionReceipt,
    cause?: unknown,
  ) {
    super(`custd: realm provision failed at step ${failedStep}`);
    this.name = "AuthProjectRealmProvisionError";
    this.cause = cause;
  }
}

const environmentPath = "/admin/auth-projects/{projectId}/environments/{environmentId}";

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
export class AuthProjectAdminClient extends AuthProjectCalls {
  constructor(
    request: ApiRequester,
    private readonly respond?: ApiResponder,
  ) {
    super(request);
  }

  /** Export rows as RFC-4180 CSV with optional formula neutralization. */
  async exportProcessingCsv(
    environmentId: string,
    organisationId: string,
    body: ProcessingCsvExportRequest,
    options?: RequestOptions,
  ): Promise<ProcessingCsvExportResult> {
    if (!this.respond) {
      throw new Error("custd: AuthProjectAdminClient requires an ApiResponder for exportProcessingCsv");
    }
    const response = await this.respond(
      "POST",
      apiPath("/processing/environments/{environmentId}/organisations/{organisationId}/exports/csv", {
        environmentId,
        organisationId,
      }),
      body,
      options,
    );
    return {
      contentType: response.headers.get("content-type") ?? "text/csv; charset=utf-8",
      csv: await response.text(),
    };
  }

  /** Import people, given as rows or as CSV text that `parsePrincipalImportCsv` reads. */
  async importApplicationPrincipals(
    projectId: string,
    environmentId: string,
    people: PrincipalImportRequest | string,
    options?: RequestOptions,
  ): Promise<PrincipalImportResponse> {
    const body = typeof people === "string" ? { rows: parsePrincipalImportCsv(people) } : people;
    return super.importApplicationPrincipals(projectId, environmentId, body, options);
  }

  /**
   * Store one manifest file of a pending release as its raw bytes. The server
   * refuses bytes whose size or sha256 differ from the manifest.
   */
  uploadAppReleaseFile(
    projectId: string,
    environmentId: string,
    releaseId: string,
    filePath: string,
    bytes: Uint8Array,
    options?: RequestOptions,
  ): Promise<AppReleaseUploadedFile> {
    const path = apiPath(
      `${environmentPath}/releases/{releaseId}/files`,
      { projectId, environmentId, releaseId },
      { path: filePath },
    );
    return this.request<AppReleaseUploadedFile>("POST", path, bytes, options);
  }

  /**
   * Store one manifest file of a pending client release as its raw bytes, addressed by operating
   * system, architecture and file name. The server refuses bytes whose size or sha256 differ
   * from the manifest.
   */
  uploadClientReleaseFile(
    projectId: string,
    environmentId: string,
    releaseId: string,
    os: string,
    arch: string,
    name: string,
    bytes: Uint8Array,
    options?: RequestOptions,
  ): Promise<ClientReleaseUploadedFile> {
    const path = apiPath(`${environmentPath}/client-releases/{releaseId}/files/{os}/{arch}/{name}`, {
      projectId,
      environmentId,
      releaseId,
      os,
      arch,
      name,
    });
    return this.request<ClientReleaseUploadedFile>("POST", path, bytes, options);
  }

  /**
   * Publish a batch of channel revision changes for the app. Call it with the app's server
   * credential holding `apps.realtime.publish`. Applies a short default timeout when no `signal`
   * is passed so publishing never blocks an app write.
   */
  async publishAppRealtimeChanges(
    environmentId: string,
    batch: AppRealtimePublishBatch,
    options?: RequestOptions,
  ): Promise<AppRealtimePublishResult> {
    const path = apiPath("/realtime/environments/{environmentId}/changes", { environmentId });
    if (options?.signal) {
      return this.request<AppRealtimePublishResult>("POST", path, batch, options);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), APP_REALTIME_PUBLISH_DEFAULT_TIMEOUT_MS);
    try {
      return await this.request<AppRealtimePublishResult>("POST", path, batch, {
        ...options,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Mint a short-lived listen-only grant for up to 16 channels. Call it with the app's server
   * credential holding `apps.realtime.publish` and hand the grant to the client.
   */
  createAppRealtimeGrant(
    environmentId: string,
    request: AppRealtimeGrantRequest,
    options?: RequestOptions,
  ): Promise<AppRealtimeGrant> {
    return this.request<AppRealtimeGrant>(
      "POST",
      apiPath("/realtime/environments/{environmentId}/grants", { environmentId }),
      request,
      options,
    );
  }

  /**
   * Read visible realtime live-update state for the app. Callable with an app server credential
   * holding `apps.realtime.publish` or by a signed-in member allowed to read the app.
   */
  getAppRealtimeStatus(environmentId: string, options?: RequestOptions): Promise<AppRealtimeStatus> {
    return this.request<AppRealtimeStatus>(
      "GET",
      apiPath("/realtime/environments/{environmentId}/status", { environmentId }),
      undefined,
      options,
    );
  }

  /** Upload or replace the realm's brand logo. The server checks the image format from its bytes. */
  setAuthProjectBrandLogo(
    projectId: string,
    environmentId: string,
    logo: Blob,
    filename = "logo",
    options?: RequestOptions,
  ): Promise<AuthProjectBrandLogo> {
    const form = new FormData();
    form.append("logo", logo, filename);
    const path = apiPath(`${environmentPath}/brand/logo`, { projectId, environmentId });
    return this.request<AuthProjectBrandLogo>("POST", path, form, options);
  }

  /** Upload or replace the realm's browser-tab icon. A realm without one shows its logo. */
  setAuthProjectBrandFavicon(
    projectId: string,
    environmentId: string,
    favicon: Blob,
    filename = "favicon",
    options?: RequestOptions,
  ): Promise<AuthProjectBrandLogo> {
    const form = new FormData();
    form.append("favicon", favicon, filename);
    const path = apiPath(`${environmentPath}/brand/favicon`, { projectId, environmentId });
    return this.request<AuthProjectBrandLogo>("POST", path, form, options);
  }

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
  async provisionRealm(
    projectId: string,
    environmentId: string,
    request: AuthProjectRealmProvisionRequest,
    options?: RequestOptions,
  ): Promise<AuthProjectRealmProvisionReceipt> {
    const base = requireRealmBaseKey(options);
    const receipt: AuthProjectRealmProvisionReceipt = { projectId, environmentId };

    let apply: AuthProjectOperation;
    try {
      apply = await this.applyEnvironmentDesiredState(projectId, environmentId, request.desiredStateRequest, {
        ...options,
        idempotencyKey: `${base}:apply`,
      });
    } catch (error) {
      receipt.failedStep = "apply";
      throw new AuthProjectRealmProvisionError("apply", receipt, error);
    }
    receipt.apply = apply;

    // The enable names the revision the apply committed. The service compares the
    // expected revision against the environment's current revision, which the apply
    // just advanced, so the caller's read must not be reused here.
    let directory: AuthProjectOperation;
    try {
      directory = await this.actOnDirectory(
        projectId,
        environmentId,
        "enable",
        { poolId: request.directoryPoolId, expectedRevision: apply.revision },
        { ...options, idempotencyKey: `${base}:directory-enable` },
      );
    } catch (error) {
      receipt.failedStep = "directory_enable";
      throw new AuthProjectRealmProvisionError("directory_enable", receipt, error);
    }
    receipt.directory = directory;

    // Enabling advanced the revision again, so the observation the apply recorded is
    // behind the environment. Reconcile at the directory's revision to record the
    // provider state that describes the configuration as it is now.
    let reconcile: AuthProjectClientSyncReport;
    try {
      reconcile = await this.reconcileEnvironmentClients(
        projectId,
        environmentId,
        { expectedRevision: directory.revision },
        { ...options, idempotencyKey: `${base}:client-reconcile` },
      );
    } catch (error) {
      receipt.failedStep = "client_reconcile";
      throw new AuthProjectRealmProvisionError("client_reconcile", receipt, error);
    }
    receipt.reconcile = reconcile;

    // Status is a read, so it does not carry the workflow's write key.
    let status: AuthProjectStatus;
    try {
      status = await this.getEnvironmentStatus(projectId, environmentId, {
        ...options,
        idempotencyKey: undefined,
      });
    } catch (error) {
      receipt.failedStep = "status";
      throw new AuthProjectRealmProvisionError("status", receipt, error);
    }
    receipt.status = status;
    if (!status.reconciled) {
      receipt.failedStep = "status";
      throw new AuthProjectRealmProvisionError(
        "status",
        receipt,
        new AuthProjectRealmNotConvergedError(status.reconcileNote),
      );
    }

    return receipt;
  }
}

/**
 * Parse a CSV string into `PrincipalImportRow[]`. Accepts camelCase or snake_case headers:
 * `email` (required), `firstName`/`first_name`, `lastName`/`last_name`, `passwordHash`/`password_hash`,
 * `organisationId`/`organisation_id`, `organisationSlug`/`organisation_slug`, `role`, `roles` (`;` or `|` separated).
 */
export function parsePrincipalImportCsv(csv: string): PrincipalImportRow[] {
  const records = parseCsvRecords(csv);
  if (records.length === 0) return [];
  const headerRow = records[0];
  if (!headerRow) return [];
  const headers = headerRow.map((h) => h.trim().toLowerCase().replace(/_/g, ""));
  if (!headers.includes("email")) {
    throw new Error("custd: principal import CSV requires an 'email' header column");
  }
  const rows: PrincipalImportRow[] = [];
  for (let i = 1; i < records.length; i += 1) {
    const cells = records[i];
    if (!cells || cells.every((c) => c.trim() === "")) continue;
    const row: PrincipalImportRow = { email: "" };
    for (let col = 0; col < headers.length; col += 1) {
      const value = (cells[col] ?? "").trim();
      if (value === "") continue;
      switch (headers[col]) {
        case "email":
          row.email = value;
          break;
        case "firstname":
          row.firstName = value;
          break;
        case "lastname":
          row.lastName = value;
          break;
        case "passwordhash":
          row.passwordHash = value;
          break;
        case "organisationid":
          row.organisationId = value;
          break;
        case "organisationslug":
          row.organisationSlug = value;
          break;
        case "role":
          row.role = value;
          break;
        case "roles":
          row.roles = value
            .split(/[;|]/)
            .map((r) => r.trim())
            .filter((r) => r.length > 0);
          break;
        default:
          break;
      }
    }
    if (row.email === "") {
      throw new Error(`custd: principal import CSV row ${i + 1} is missing required email`);
    }
    rows.push(row);
  }
  return rows;
}

function parseCsvRecords(csv: string): string[][] {
  const input = csv.replace(/^\uFEFF/, "");
  const records: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\r") {
      if (input[i + 1] === "\n") i += 1;
      row.push(cell);
      records.push(row);
      row = [];
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      records.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (inQuotes) {
    throw new Error("custd: principal import CSV has an unterminated quoted field");
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    records.push(row);
  }
  return records;
}

// The service bounds an Idempotency-Key at 8 to 128 characters. A realm provision
// derives one key per mutating step by appending a suffix to the caller's base key,
// so the base itself is bounded here to keep every derived key legal. The longest
// suffix is ":directory-enable" (17 characters), matching the Go contract.
const realmMinKeyLength = 8;
const realmMaxKeyLength = 128;
const realmLongestSuffix = ":directory-enable";

// requireRealmBaseKey validates the workflow's base key before any request is sent,
// so a caller gets one clear error instead of a service rejection on a derived key
// whose suffix pushed it past the bound.
function requireRealmBaseKey(options: RequestOptions | undefined): string {
  const base = options?.idempotencyKey?.trim() ?? "";
  if (base === "") {
    throw new Error("custd: auth-project realm provision requires a base idempotency key");
  }
  if (base.length < realmMinKeyLength) {
    throw new Error(`custd: auth-project realm base idempotency key must be at least ${realmMinKeyLength} characters`);
  }
  const maxBase = realmMaxKeyLength - realmLongestSuffix.length;
  if (base.length > maxBase) {
    throw new Error(
      `custd: auth-project realm base idempotency key must be at most ${maxBase} characters so every per-step key stays within ${realmMaxKeyLength}`,
    );
  }
  return base;
}
