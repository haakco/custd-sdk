// How a generated client sends its calls. CustdClient supplies the requesters; signing in, the acting company, retries
// and errors happen there.

/** The server-side identifiers of one answer. `requestId` is empty when the server sent none. */
export type ResponseMetadata = { requestId: string };

export type RequestOptions = {
  signal?: AbortSignal;
  /** Stable key for retry-safe POST operations supported by the API. */
  idempotencyKey?: string;
  /**
   * The platform user a machine credential acts for, sent as
   * X-Custd-Owning-User-UUID. Required by the /admin/auth-projects surface for a
   * machine caller; a human administrator's own token subject is the actor and
   * leaves it unset.
   */
  owningUserUuid?: string;
  /**
   * Receives the server's request identifier of this call's answer, accepted or refused, so a
   * caller can quote the request the server logged. A refusal also carries it as `requestId`.
   */
  metadata?: ResponseMetadata;
};

/** The options of a call that a system administrator can aim at one company. */
export type CompanyRequestOptions = RequestOptions & {
  /** The company the call acts on; the caller's own when left out. */
  companySlug?: string;
};

/** The header that names the company an operator acts for, on the calls that take it there and not in the query. */
export const EFFECTIVE_COMPANY_HEADER = "X-Custd-Effective-Company";

export function companyHeader(options?: CompanyRequestOptions): Record<string, string> {
  return options?.companySlug ? { [EFFECTIVE_COMPANY_HEADER]: options.companySlug } : {};
}

/** Sends one call and reads its JSON answer. The path starts below /api/v1. */
export type ApiRequester = <T>(
  method: string,
  path: string,
  body?: unknown,
  options?: RequestOptions,
  headers?: Record<string, string>,
) => Promise<T>;

/** Sends one call and returns the accepted response, for an answer that is not JSON. */
export type ApiResponder = (
  method: string,
  path: string,
  body?: unknown,
  options?: RequestOptions,
  headers?: Record<string, string>,
) => Promise<Response>;

/** The answer of a read that names the ETag the caller already has. */
export type AppConditionalRead<T> =
  | { status: "modified"; data: T; etag: string | null }
  | { status: "not_modified"; etag: string };

type QueryValue = string | number | boolean | readonly string[] | null | undefined;

/**
 * Fills the `{name}` places of a route and adds the query values that are set. A list is one comma-separated value. An
 * empty place, `.` or `..` would reach another route, so it is refused.
 */
export function apiPath(
  route: string,
  places: Record<string, string | number>,
  query: Record<string, QueryValue> = {},
): string {
  const path = route.replace(/\{([^}]+)\}/g, (_, name: string) => {
    const value = String(places[name] ?? "");
    if (["", ".", ".."].includes(value.trim())) throw new Error(`custd: the call needs a valid ${words(name)}`);
    return encodeURIComponent(value);
  });
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== "") search.set(name, String(value));
  }
  return search.size > 0 ? `${path}?${search}` : path;
}

/** `exportId` and `exportID` read as "export id". */
function words(name: string): string {
  return name.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase();
}

/**
 * Custd sends an empty list or map as null in places. This replaces each null at the given places with an empty one. A
 * place is a dotted path: `[]` is every item of the list before it, `.{}` every value of a map, a name with `{}` a map,
 * and `[]` alone the answer itself.
 */
export function fillLists<T>(answer: T, places: readonly string[]): T {
  const root = { answer };
  for (const place of places) {
    const steps = place.replace(/\[\]/g, ".[]").split(".").filter(Boolean);
    fill(root, place === "[]" ? ["answer"] : ["answer", ...steps]);
  }
  return root.answer;
}

function fill(node: unknown, [step = "", ...rest]: string[]): void {
  if (typeof node !== "object" || node === null) return;
  if (step === "[]" || step === "{}") {
    for (const item of Object.values(node)) fill(item, rest);
    return;
  }
  const record = node as Record<string, unknown>;
  const name = step.replace("{}", "");
  if (rest.length > 0) fill(record[name], rest);
  else if (record[name] === null) record[name] = name === step ? [] : {};
}

/** Refuses a call without its idempotency key, on the routes that need one. */
export function requireIdempotencyKey(options: RequestOptions | undefined): RequestOptions {
  if (!options?.idempotencyKey?.trim()) throw new Error("custd: an idempotency key is required");
  return options;
}

/** Makes the idempotency key a caller left out, for a call that is sent once. */
export function withIdempotencyKey(options: RequestOptions | undefined): RequestOptions {
  return { ...options, idempotencyKey: options?.idempotencyKey ?? uuidv7() };
}

/** Reads a route that answers 304 while the caller's ETag still holds. */
export async function conditionalRead<T>(
  respond: ApiResponder,
  path: string,
  etag: string | undefined,
  options?: RequestOptions,
  lists: readonly string[] = [],
): Promise<AppConditionalRead<T>> {
  const response = await respond("GET", path, undefined, options, etag ? { "If-None-Match": etag } : {});
  if (response.status === 304 && etag) return { status: "not_modified", etag };
  const data = fillLists((await response.json()) as T, lists);
  return { status: "modified", data, etag: response.headers.get("ETag") };
}

// Custd requires a canonical RFC 9562 version 7 UUID as the Idempotency-Key of an OAuth client mutation.
function uuidv7(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  let timestamp = Date.now();
  for (let index = 5; index >= 0; index -= 1) {
    bytes[index] = timestamp % 256;
    timestamp = Math.floor(timestamp / 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
