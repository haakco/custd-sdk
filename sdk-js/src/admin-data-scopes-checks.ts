import type {
  DataScopeCreateRequest,
  DataScopeGrant,
  DataScopeGrantQuery,
  DataScopeGrantTarget,
  DataScopeUpdateRequest,
} from "./admin-data-scopes.js";

// These checks look at shape only. The server decides which principals exist and what they may hold.

const DATA_SCOPE_CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]*$/;
const DATA_SCOPE_UUID_PATTERN = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

/** The server's OAuth producer client ID bound, which includes already-issued credentials. */
const MAX_DATA_SCOPE_CLIENT_ID_BYTES = 255;

/** A machine principal's client ID: non-empty, at most 255 bytes, no surrounding whitespace. */
function validDataScopeClientId(value: string): boolean {
  return (
    value !== "" && new TextEncoder().encode(value).length <= MAX_DATA_SCOPE_CLIENT_ID_BYTES && value === value.trim()
  );
}

export function validDataScopeCode(value: string): boolean {
  return value.length >= 1 && value.length <= 128 && DATA_SCOPE_CODE_PATTERN.test(value);
}

export function validDataScopeName(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length >= 1 && trimmed.length <= 100;
}

function assertDataScopeCode(value: string, label: string): void {
  if (!validDataScopeCode(value)) {
    throw new RangeError(`custd: ${label} code must be 1-128 characters matching ${DATA_SCOPE_CODE_PATTERN.source}`);
  }
}

function assertDataScopeName(value: string, label: string): void {
  if (!validDataScopeName(value)) {
    throw new RangeError(`custd: ${label} name must be 1-100 characters`);
  }
}

/** Refuses a code or name the server would refuse. */
export function assertDataScopeCreate(sent: DataScopeCreateRequest): DataScopeCreateRequest {
  assertDataScopeCode(sent.code, "data scope");
  assertDataScopeName(sent.name, "data scope");
  return sent;
}

export function assertDataScopeUpdate(update: DataScopeUpdateRequest): DataScopeUpdateRequest {
  const hasName = update.name !== undefined;
  const hasStatus = update.status !== undefined;
  if (!hasName && !hasStatus) {
    throw new RangeError(`custd: data scope update requires a name or a status`);
  }
  if (hasName) {
    assertDataScopeName(update.name as string, "data scope");
  }
  if (hasStatus && update.status !== "active" && update.status !== "disabled") {
    throw new RangeError(`custd: data scope status must be "active" or "disabled"`);
  }
  return update;
}

/** Refuses a principal that is not exactly one person or one machine. */
export function assertDataScopePrincipal<T extends DataScopeGrantQuery>(principal: T): T {
  const hasUser = principal.userUuid !== undefined;
  const hasClient = principal.clientId !== undefined;
  if (principal.kind === "human") {
    if (!hasUser || hasClient || !DATA_SCOPE_UUID_PATTERN.test(principal.userUuid as string)) {
      throw new RangeError("custd: a human principal requires userUuid and no clientId");
    }
    return principal;
  }
  if (principal.kind === "machine") {
    if (!hasClient || hasUser || !validDataScopeClientId(principal.clientId as string)) {
      throw new RangeError("custd: a machine principal requires a bounded clientId and no userUuid");
    }
    return principal;
  }
  throw new RangeError('custd: data scope principal kind must be "human" or "machine"');
}

function assertDataScopeTarget(target: DataScopeGrantTarget): void {
  switch (target.kind) {
    case "parent":
      if (target.scopeUuid !== undefined || target.resourceUuid !== undefined) {
        throw new RangeError("custd: a parent target carries no scope or resource");
      }
      return;
    case "sub_client":
      if (!DATA_SCOPE_UUID_PATTERN.test(target.scopeUuid ?? "") || target.resourceUuid !== undefined) {
        throw new RangeError("custd: a sub_client target requires scopeUuid and no resourceUuid");
      }
      return;
    case "resource":
      if (
        !DATA_SCOPE_UUID_PATTERN.test(target.scopeUuid ?? "") ||
        !DATA_SCOPE_UUID_PATTERN.test(target.resourceUuid ?? "")
      ) {
        throw new RangeError("custd: a resource target requires scopeUuid and resourceUuid");
      }
      return;
    default:
      throw new RangeError('custd: data scope grant target kind must be "parent", "sub_client" or "resource"');
  }
}

export function assertDataScopeGrant(grant: DataScopeGrant): DataScopeGrant {
  assertDataScopePrincipal(grant.principal);
  assertDataScopeTarget(grant.target);
  if (grant.action !== "read" && grant.action !== "write") {
    throw new RangeError('custd: data scope action must be "read" or "write"');
  }
  return grant;
}
