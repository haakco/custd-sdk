import { type APP_ITEM_KINDS, APP_LINK_ROLES, type AppItemKind, type AppLinkRole } from "./admin-auth-project-calls.js";
import type { AppProjectEstimateList } from "./admin-measurement-project-calls.js";
import type { AppModelCreate, AppUncertaintyModel } from "./admin-uncertainty-models.js";
import { APP_ALERT_ERROR_CODES } from "./app-alerts.js";
import type { AppForecastInterval } from "./measurement-project-runs.js";
import type { AppForecastMethod } from "./shared-types.js";

// Shared DTOs, problem codes and link helpers for app items. Link tokens travel only in the
// Authorization header: never in a URL, a log line or an error message.

export const APP_ITEM_SITE_KEY_HEADER = "X-Custd-Site-Key";
/** Carries the signed-in user's access token beside the link token. */
export const APP_ITEM_USER_TOKEN_HEADER = "X-Custd-User-Token";

export const APP_ITEM_OWNERSHIPS = {
  unowned: "unowned",
  yours: "yours",
  other: "other",
} as const;

/** How the item's owner relates to the signed-in caller. */
export type AppItemOwnership = (typeof APP_ITEM_OWNERSHIPS)[keyof typeof APP_ITEM_OWNERSHIPS];

export const APP_MEASUREMENT_PROJECT_KINDS = {
  deadlineForecast: "deadline_forecast",
  runwayForecast: "runway_forecast",
} as const;

export type AppMeasurementProjectKind =
  (typeof APP_MEASUREMENT_PROJECT_KINDS)[keyof typeof APP_MEASUREMENT_PROJECT_KINDS];

/** Problem codes the app routes answer with. */
export const APP_ITEM_ERROR_CODES = {
  keyRefused: "app_key_refused",
  linkRefused: "app_link_refused",
  readOnlyLink: "app_link_read_only",
  notFound: "app_item_not_found",
  wrongKind: "app_item_wrong_kind",
  createLimited: "app_item_create_limited",
  measurementLimit: "app_item_measurement_limit",
  seriesRequired: "app_item_series_required",
  collectionFull: "app_item_collection_full",
  notCollectable: "app_item_not_collectable",
  invalid: "app_item_invalid",
  forecastMissing: "app_forecast_missing",
  /** Another user already owns the item. */
  claimed: "app_item_claimed",
  /** The user access token does not sign anyone in to this app: sign in again. */
  userRefused: "app_user_refused",
  /** The sign-in could not be checked right now; retry, and keep the user signed in. */
  userCheckUnavailable: "app_user_check_unavailable",
  /** The route acts for a signed-in user and none was presented. */
  signInRequired: "app_sign_in_required",
  /** The request never got an answer: offline, DNS, CORS refusal. */
  network: "network",
  /** A success answer whose body was not JSON. */
  invalidResponse: "invalid_response",
  /** The hosted app has no app data capability, or did not start. */
  unavailable: "app_data_unavailable",
} as const;

// ---- Requests (Admin API /api/v1/app/items, /api/v1/app/item) ----

export type AppMeasurementSeriesCreate = {
  seriesCode: string;
  name: string;
  unitSlug: string;
  unitLabel?: string;
  completionDirection: string;
  source: string;
};

export type AppMeasurementTargetCreate = {
  targetCode: string;
  name: string;
  targetValue: number;
  /** RFC 3339. */
  targetDate?: string;
  state: string;
};

/** The project a measurement_project item wraps. Custd chooses its project code. */
export type AppMeasurementProjectCreate = {
  kind: AppMeasurementProjectKind;
  name: string;
  description?: string;
  series: AppMeasurementSeriesCreate[];
  target: AppMeasurementTargetCreate;
};

export type AppItemCreateRequest =
  | {
      kind: typeof APP_ITEM_KINDS.measurementProject;
      /** Seconds without a change before the item is deleted: 60 to 31536000, default 7 days. */
      idleExpirySeconds?: number;
      measurementProject: AppMeasurementProjectCreate;
    }
  | {
      kind: typeof APP_ITEM_KINDS.linkCollection;
      idleExpirySeconds?: number;
      name?: string;
    }
  | { kind: typeof APP_ITEM_KINDS.uncertaintyModel; idleExpirySeconds?: number; uncertaintyModel: AppModelCreate };

/** Changes only the fields it names. */
export type AppProjectUpdateRequest = {
  name?: string;
  description?: string;
  status?: string;
  definitionOfDone?: string;
  deliveryTargetDate?: string;
  forecastMethod?: AppForecastMethod;
  runSimilar?: boolean;
};

export type AppItemSettingsRequest = {
  name?: string;
  idleExpirySeconds?: number;
  project?: AppProjectUpdateRequest;
};

export type AppPlanPart = {
  itemUuid: string;
  required: boolean;
  prerequisites: string[];
  /** True when the referenced item has expired or been deleted. */
  missing?: boolean;
  /** Minimum days the part takes once its prerequisites finish (for waiting parts). */
  durationMinDays?: number | null;
  /** Maximum days the part takes once its prerequisites finish (for waiting parts). */
  durationMaxDays?: number | null;
  /** RFC 3339 UTC timestamp when a duration-only part (with no prerequisites) started waiting. */
  durationStartedAt?: string | null;
};

export type AppPlan = {
  name?: string;
  revision: number;
  deadline?: string;
  parts: AppPlanPart[];
};

/** Per-part completion and critical-path statistics within a plan forecast. */
export type AppPlanPartForecast = {
  itemUuid: string;
  required: boolean;
  criticalPathFraction: number;
  completedAt?: string;
  completionMedian?: string;
  completionInterval?: AppForecastInterval;
  horizonMissFraction?: number;
};

export type AppPlanForecast = {
  revision: number;
  asOf: string;
  horizon: string;
  model: string;
  requiredParts: number;
  completedParts: number;
  canceledParts?: number;
  missingParts: string[];
  deadlineProbability?: number;
  median?: string;
  /** Median of the immediately preceding stored forecast, when available. */
  previousMedian?: string;
  lower?: string;
  upper?: string;
  horizonMissFraction?: number;
  observedProgress?: AppPlanProgressPoint[];
  projectedProgress?: AppPlanProgressBand[];
  parts?: AppPlanPartForecast[];
};

export type AppPlanProgressPoint = { at: string; completed: number };
export type AppPlanProgressBand = { at: string; lower: number; median: number; upper: number };

export type AppPlanUpdate = {
  expectedRevision: number;
  deadline?: string | null;
  parts: Array<AppPlanPart & { linkToken?: string }>;
};

export type AppMeasurementRow = {
  /** Optional when the project has one series. */
  seriesUuid?: string;
  /** RFC 3339. */
  observedAt: string;
  value: number;
  idempotencyKey?: string;
  observationUuid?: string;
};

export type AppMeasurementBulkRequest = { rows: AppMeasurementRow[] };

export type AppProjectCompleteRequest = { completedAt: string };

/** Keyset paging for an item's runs or measurements: `after` is the previous page's `nextCursor`. */
export type AppItemPageOptions = { item?: string; after?: string; limit?: number };

/** Measurement paging; `run` reads another run of the same series instead of the item's own. */
export type AppItemMeasurementPageOptions = AppItemPageOptions & { run?: string };

export type AppItemRun = { runUuid: string; name: string; status: string; createdAt: string };

export type AppItemRunPage = { runs: AppItemRun[]; nextCursor?: string };

export type AppItemMeasurement = { observationUuid: string; seriesUuid: string; observedAt: string; value: number };

export type AppItemMeasurementPage = { runUuid: string; rows: AppItemMeasurement[]; nextCursor?: string };

/** The token from an alert email's unsubscribe link. */
export type AppAlertUnsubscribeRequest = { token: string };

export type AppLinkCollectionEntryAddRequest = {
  /** A share (or owner) link token of another item of this app. */
  token: string;
};

// ---- Responses ----

export type AppItem = {
  itemUuid: string;
  kind: AppItemKind;
  role: AppLinkRole;
  ownership: AppItemOwnership;
  version: number;
  idleExpirySeconds: number;
  updatedAt: string;
  expiresAt: string;
};

export type AppItemLink = {
  linkUuid: string;
  role: AppLinkRole;
  /** The share token again, for share links created or rotated since recovery was enabled. */
  shareToken?: string;
  createdAt: string;
};

export type AppMeasurementSeries = {
  seriesUuid: string;
  seriesCode: string;
  name: string;
  unitSlug: string;
  unitLabel?: string;
  completionDirection: string;
  source: string;
};

export type AppMeasurementTarget = {
  targetUuid: string;
  targetCode: string;
  name: string;
  targetValue: number;
  targetDate?: string;
  state: string;
  completedAt?: string;
};

export type AppMeasurementProject = {
  projectUuid: string;
  projectCode: string;
  kind: string;
  status: string;
  name: string;
  description: string;
  series?: AppMeasurementSeries[];
  target?: AppMeasurementTarget;
  delivery: { definitionOfDone: string; targetDate?: string; completedAt?: string };
  run: { seriesRootUuid?: string; similar: boolean; forecastMethod?: string };
  createdAt: string;
  updatedAt: string;
};

export type AppLinkCollectionEntry = {
  entryUuid: string;
  itemUuid: string;
  kind: AppItemKind;
  position: number;
  /** The entry's share token, when its stored link is recoverable. */
  shareToken?: string;
  createdAt: string;
};

/** A counter item's progress toward its target. */
export type AppItemCounterProgress = {
  current?: number;
  percent?: number;
  forecastP50?: string;
};

/** A model item's headline quantity at its 5th, 50th and 95th percentiles. */
export type AppModelPreview = {
  quantity: string;
  p5: number;
  p50: number;
  p95: number;
};

/** An item with its kind's content. `links` is listed for an owner link only. */
export type AppItemRead = {
  item: AppItem;
  links?: AppItemLink[];
  measurementProject?: AppMeasurementProject;
  estimates?: AppProjectEstimateList;
  linkCollection?: { name?: string; entries: AppLinkCollectionEntry[] | null };
  plan?: AppPlan;
  uncertaintyModel?: AppUncertaintyModel;
  measurementRuns?: { runs: AppItemRun[] | null; nextCursor?: string };
  counterProgress?: AppItemCounterProgress;
  modelPreview?: AppModelPreview;
};

/** A new item and its two links. Each token is shown this once: keep it, Custd cannot. */
export type AppItemCreated = {
  item: AppItemRead;
  ownerToken: string;
  shareToken: string;
};

/** The replacement for a rotated link. The token is shown this once. */
export type AppItemLinkRotated = { link: AppItemLink; token: string };

export type AppMeasurementResult = {
  rowIndex: number;
  success: boolean;
  observationUuid?: string;
  status?: number;
  type?: string;
  title?: string;
  detail?: string;
};

/** Each row's outcome. `completedTargetUuid` names a target an accepted measurement reached. */
export type AppMeasurementBulkResponse = {
  importId: string;
  accepted: number;
  rejected: number;
  results: AppMeasurementResult[] | null;
  completedTargetUuid?: string;
};

/** One item of "my items", with its kind's name and short status so a list needs no reads. */
export type AppItemSummary = AppItem & {
  /** The project's or model's name; empty for a link collection. */
  name: string;
  /** The project's status; empty for a link collection or a model. */
  status: string;
  /** The code of a measurement project's first series. */
  seriesCode?: string;
};

/** "My items": at most 200, most recently changed first. */
export type AppItemList = { items: AppItemSummary[] | null };

export type AppReadOptions = {
  /** Read an item of the presented link collection by its UUID. */
  item?: string;
  /** The ETag of the last read; the answer is `not_modified` while it holds. */
  etag?: string;
};

export type AppProblem = {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  code?: string;
  traceId?: string;
  fields?: Record<string, string>;
  retryability?: "none" | "bounded";
  /** Per-element refusals; `subject` names the element, such as a model quantity. */
  fieldErrors?: AppFieldError[];
};

export type AppFieldError = { subject?: string; field: string; code: string; message: string };

export class AppItemError extends Error {
  readonly name = "AppItemError";

  constructor(
    /** HTTP status; null when no answer arrived. */
    readonly status: number | null,
    readonly code: string,
    readonly problem?: AppProblem,
  ) {
    super(`custd: app item request failed [status=${status ?? "none"} code=${code}]`);
  }

  /** The user must sign in (again): their access token was refused, or none was sent. */
  get signInNeeded(): boolean {
    return this.code === APP_ITEM_ERROR_CODES.userRefused || this.code === APP_ITEM_ERROR_CODES.signInRequired;
  }

  /** Alert email needs a verified address: the signed-in user must verify one first. */
  get verifiedEmailNeeded(): boolean {
    return this.code === APP_ALERT_ERROR_CODES.noVerifiedEmail;
  }

  /** Retrying cannot help: the link, key or request itself was refused. */
  get terminal(): boolean {
    return (
      this.status !== null && this.status >= 400 && this.status < 500 && this.status !== 408 && this.status !== 429
    );
  }
}

// ---- Client ----

/**
 * Who calls an item route: a link token (`Authorization: Bearer`), the signed-in user's access
 * token (`X-Custd-User-Token`), or both. `send` is the one place that turns it into headers.
 */
export type AppItemCredential = { linkToken?: string; userToken?: string };

/**
 * How a call reaches its item: a link token, or `{ item }` for an item the signed-in user owns,
 * reached with their access token and no link.
 */
export type AppItemAccess = string | { item: string };

// ---- Links ----

/** A link token is 32 random bytes as unpadded base64url. */
const LINK_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export type AppItemLinkParts = {
  /** The app's host, such as `counter.apps.custd.com`. */
  host: string;
  /** The page path of the item's kind, such as `c` for a counter. */
  kindPath: string;
  token: string;
};

/**
 * The owner page: the token sits in the fragment, which browsers never send to a server, so no
 * request log or page view records it.
 */
export function appItemOwnerUrl(parts: AppItemLinkParts): string {
  return `https://${parts.host}/edit/${encodeURIComponent(parts.kindPath)}#${parts.token}`;
}

/** The read-only share page. A share token may sit in the path because it only reads. */
export function appItemShareUrl(parts: AppItemLinkParts): string {
  return `https://${parts.host}/${encodeURIComponent(parts.kindPath)}/${parts.token}`;
}

export type ParsedAppItemLink = {
  token: string;
  /** Known from the URL shape; absent for a bare token. */
  role?: AppLinkRole;
  kindPath?: string;
};

/** Reads a pasted owner URL, share URL or bare token. Returns null when it holds no link token. */
export function parseAppItemLink(input: string): ParsedAppItemLink | null {
  const value = input.trim();
  if (LINK_TOKEN_PATTERN.test(value)) return { token: value };
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const segments = url.pathname.split("/").filter((segment) => segment !== "");
  const fragment = url.hash.replace(/^#/, "");
  if (segments[0] === "edit" && segments.length === 2 && LINK_TOKEN_PATTERN.test(fragment)) {
    return { token: fragment, role: APP_LINK_ROLES.owner, kindPath: segments[1] };
  }
  const last = segments[segments.length - 1];
  if (segments.length === 2 && last !== undefined && LINK_TOKEN_PATTERN.test(last)) {
    return { token: last, role: APP_LINK_ROLES.share, kindPath: segments[0] };
  }
  return null;
}
