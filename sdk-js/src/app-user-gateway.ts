import type { CreateCSVImportRequest, FieldRule, ImportDetail } from "./admin-auth-project-calls.js";
import type { AppClient } from "./app-client.js";
import type { UpdatePreferencesRequest } from "./app-notifications.js";
import {
  type ApplicationPrincipal,
  ApplicationTokenKeysUnavailableError,
  ApplicationTokenRefusedError,
  type ApplicationTokenVerifier,
} from "./application-token-verifier.js";
import { CustdRequestError } from "./index.js";

/** Where the Custd React components expect the gateway. */
export const APP_USER_GATEWAY_PREFIX = "/api/custd";

const MAX_BODY_BYTES = 1024 * 1024;
const MAX_IMPORT_BODY_BYTES = 10 * 1024 * 1024;
const IMPORT_PREVIEW_ROWS = 100;
const IMPORT_BATCH_ROWS = 500;
const ADMINISTRATOR_ROLE = "administrator";
const DEFAULT_IMPORT_ROLES = [ADMINISTRATOR_ROLE, "member"];
const IDENTIFIER = /^[A-Za-z0-9_-]{1,128}$/;

const MESSAGES = {
  unauthorized: "Sign in again to continue.",
  sign_in_unavailable: "Sign-in could not be checked. Try again shortly.",
  not_found: "Not found.",
  body_too_large: "The request is too large.",
  invalid_request: "The request is not valid.",
  import_not_allowed: "Your role does not allow importing data.",
  import_handler_failed: "The import was saved but the app could not finish it. Try again.",
  conflict: "This was changed by someone else. Reload and try again.",
  rate_limited: "Too many requests. Try again shortly.",
  custd_unavailable: "This is unavailable right now. Try again shortly.",
  organisation_not_found: "This organisation no longer exists.",
  membership_not_found: "This person is no longer a member.",
  invitation_not_found: "This invitation no longer exists.",
  invitation_conflict: "This person is already a member or already invited.",
  role_unknown: "This role does not exist.",
  privilege_escalation_refused: "Your role does not allow this change.",
  last_administrator_protected: "The last administrator cannot be changed or removed.",
  import_not_found: "This import no longer exists.",
  import_row_not_found: "This row no longer exists in the import.",
  import_has_errors: "Fix or skip the rows with errors before importing.",
  invalid_import_state: "This import can no longer be changed.",
  invalid_csv_import: "This CSV file or its column mapping is not valid.",
} as const;

export type AppUserGatewayErrorCode = keyof typeof MESSAGES;

/** One column people can import, checked by Custd. `label` is what the import screen shows. */
export type AppUserImportField = FieldRule & { label?: string };

/** One valid row of a committed import. `values` is keyed by field name. */
export type AppUserImportedRow = { rowNumber: number; values: Record<string, unknown> };

export type AppUserGatewayImports = {
  /** The columns your app accepts. The browser cannot change them. */
  fields?: AppUserImportField[];
  /** Roles that may import. Default administrator and member, unless `permissions` is set. */
  roles?: string[];
  /** Permissions that may import; any one is enough. */
  permissions?: string[];
  /**
   * Stores the valid rows of a committed import in your app, at most 500 at a time. A retry repeats rows, so key what
   * you store by `importId` and `rowNumber`.
   */
  onCommitted?: (principal: ApplicationPrincipal, importId: string, rows: AppUserImportedRow[]) => Promise<void> | void;
  /** Removes what `onCommitted` stored. May be repeated. */
  onUndone?: (principal: ApplicationPrincipal, importId: string) => Promise<void> | void;
};

export type AppUserGatewayConfig = {
  /** Defaults to `app.verifier()`. */
  verifier?: Pick<ApplicationTokenVerifier, "verify">;
  imports?: AppUserGatewayImports;
};

export type AppUserGatewayRequest = {
  method: string;
  /** The path after the prefix, without the query, for example `/team/members`. */
  path: string;
  query?: URLSearchParams | Record<string, string>;
  body?: string | Uint8Array | null;
  /** The app user's access token, without `Bearer`. */
  bearerToken?: string | null;
};

export type AppUserGatewayResponse = { status: number; headers: Record<string, string>; body: string };

class GatewayRefusal extends Error {
  constructor(
    readonly status: number,
    readonly code: AppUserGatewayErrorCode,
  ) {
    super(code);
  }
}

type JsonObject = Record<string, unknown>;

type RouteCall = { principal: ApplicationPrincipal; id: string; query: URLSearchParams; body: JsonObject };

type Route = {
  method: string;
  /** `*` stands for one identifier. */
  path: string;
  maxBodyBytes?: number;
  imports?: true;
  status?: number;
  run: (call: RouteCall) => Promise<unknown>;
};

/**
 * Gives a signed-in app user the Custd screens of their own organisation: organisations, team, inbox, notification
 * preferences, plan and CSV imports. Mount it in your app server under `APP_USER_GATEWAY_PREFIX`. The person,
 * environment and organisation always come from the verified token, never from the request, and only the routes below
 * exist.
 */
export class AppUserGateway {
  private readonly verifier: Pick<ApplicationTokenVerifier, "verify">;
  private readonly imports: AppUserGatewayImports;
  private readonly routes: Route[];

  constructor(
    private readonly app: AppClient,
    config: AppUserGatewayConfig = {},
  ) {
    this.verifier = config.verifier ?? app.verifier();
    this.imports = config.imports ?? {};
    this.routes = [...this.teamRoutes(), ...this.personalRoutes(), ...this.importRoutes()];
  }

  /** Answers one request. Never throws: a refusal or failure is a response with `{ error, message }`. */
  async handle(request: AppUserGatewayRequest): Promise<AppUserGatewayResponse> {
    try {
      const { route, id } = this.match(request.method, request.path);
      const principal = await this.authenticate(request.bearerToken);
      if (route.imports && !this.mayImport(principal)) throw new GatewayRefusal(403, "import_not_allowed");
      const body = parseBody(request.body, route.maxBodyBytes ?? MAX_BODY_BYTES);
      const result = await route.run({ principal, id, query: new URLSearchParams(request.query), body });
      return result === undefined ? respond(204) : respond(route.status ?? 200, result);
    } catch (error) {
      const refusal = refusalFor(error);
      return respond(refusal.status, { error: refusal.code, message: MESSAGES[refusal.code] });
    }
  }

  private match(method: string, path: string): { route: Route; id: string } {
    const segments = path.split("/").slice(1);
    for (const route of this.routes) {
      const pattern = route.path.split("/").slice(1);
      if (route.method !== method.toUpperCase() || pattern.length !== segments.length) continue;
      const matches = pattern.every((part, index) =>
        part === "*" ? IDENTIFIER.test(segments[index]) : part === segments[index],
      );
      if (matches) return { route, id: segments[pattern.indexOf("*")] ?? "" };
    }
    throw new GatewayRefusal(404, "not_found");
  }

  private async authenticate(token: string | null | undefined): Promise<ApplicationPrincipal> {
    if (!token) throw new GatewayRefusal(401, "unauthorized");
    try {
      return await this.verifier.verify(token);
    } catch (error) {
      if (error instanceof ApplicationTokenRefusedError) throw new GatewayRefusal(401, "unauthorized");
      if (error instanceof ApplicationTokenKeysUnavailableError) throw new GatewayRefusal(503, "sign_in_unavailable");
      throw error;
    }
  }

  private mayImport(principal: ApplicationPrincipal): boolean {
    const { permissions = [] } = this.imports;
    const roles = this.imports.roles ?? (permissions.length > 0 ? [] : DEFAULT_IMPORT_ROLES);
    return (
      permissions.some((permission) => principal.permissions.includes(permission)) ||
      roles.some((role) => holdsRole(principal, role))
    );
  }

  private teamRoutes(): Route[] {
    const { teams } = this.app;
    return [
      {
        method: "GET",
        path: "/organisations",
        run: async ({ principal }) => ({
          ...(await teams.listPrincipalOrganisations(principal.subject)),
          currentOrganisationId: principal.organisationId,
        }),
      },
      {
        method: "GET",
        path: "/team/members",
        run: ({ principal }) => teams.listMembers(principal.organisationId),
      },
      {
        method: "POST",
        path: "/team/invitations",
        status: 201,
        run: async ({ principal, body }) => {
          const created = await teams.createInvitation(principal.organisationId, {
            email: required(stringField(body, "email")),
            ...roleFields(body),
            actorSubject: principal.subject,
          });
          // Custd emails the invitation. Its token would let the inviter accept as the invited person.
          return { invitation: created.invitation, expiresAt: created.expiresAt };
        },
      },
      {
        method: "DELETE",
        path: "/team/invitations/*",
        run: async ({ principal, id }) => {
          if (!holdsRole(principal, ADMINISTRATOR_ROLE)) throw new GatewayRefusal(403, "privilege_escalation_refused");
          await teams.revokeInvitation(principal.organisationId, id);
        },
      },
      {
        method: "PUT",
        path: "/team/members/*/roles",
        run: ({ principal, id, body }) =>
          teams.updateMemberRoles(principal.organisationId, id, {
            ...roleFields(body),
            actorSubject: principal.subject,
          }),
      },
      {
        method: "DELETE",
        path: "/team/members/*",
        run: async ({ principal, id }) => {
          await teams.removeMember(principal.organisationId, id, principal.subject);
        },
      },
    ];
  }

  private personalRoutes(): Route[] {
    const { inbox, entitlements } = this.app;
    return [
      {
        method: "GET",
        path: "/notifications/inbox",
        run: ({ principal, query }) =>
          inbox.list(principal.subject, {
            organisationId: principal.organisationId,
            unreadOnly: booleanQuery(query, "unreadOnly"),
            limit: numberQuery(query, "limit"),
          }),
      },
      {
        method: "POST",
        path: "/notifications/inbox/*/read",
        run: ({ principal, id }) => inbox.markRead(principal.subject, id),
      },
      {
        method: "POST",
        path: "/notifications/inbox/read-all",
        run: ({ principal }) => inbox.markAllRead(principal.subject, {}, principal.organisationId),
      },
      {
        method: "GET",
        path: "/notifications/preferences",
        run: ({ principal }) => inbox.getPreferences(principal.subject),
      },
      {
        method: "PUT",
        path: "/notifications/preferences",
        run: ({ principal, body }) => inbox.updatePreferences(principal.subject, preferencesRequest(body)),
      },
      {
        method: "GET",
        path: "/billing/plan",
        run: ({ principal }) => entitlements.getOrgPlan(principal.organisationId),
      },
      { method: "GET", path: "/billing/plans", run: () => entitlements.listPlans() },
    ];
  }

  private importRoutes(): Route[] {
    const { imports } = this.app;
    return [
      {
        method: "POST",
        path: "/csv-imports",
        imports: true,
        maxBodyBytes: MAX_IMPORT_BODY_BYTES,
        status: 201,
        run: async ({ principal, body }) =>
          this.importView(await imports.create(principal.organisationId, this.createImportRequest(body))),
      },
      {
        method: "GET",
        path: "/csv-imports/*",
        imports: true,
        run: async ({ principal, id, query }) =>
          this.importView(
            await imports.get(principal.organisationId, id, {
              limit: numberQuery(query, "limit") ?? IMPORT_PREVIEW_ROWS,
              offset: numberQuery(query, "offset"),
              onlyErrors: booleanQuery(query, "onlyErrors"),
            }),
          ),
      },
      {
        method: "PUT",
        path: "/csv-imports/*/mapping",
        imports: true,
        run: async ({ principal, id, body }) => {
          const mapping = required(stringMap(body.mapping));
          await imports.updateMapping(principal.organisationId, id, { mapping, schema: this.importSchema() });
          return this.readImport(principal, id);
        },
      },
      {
        method: "PATCH",
        path: "/csv-imports/*/rows",
        imports: true,
        run: async ({ principal, id, body }) => {
          await imports.patchRows(principal.organisationId, id, { rows: rowPatches(body.rows) });
          return this.readImport(principal, id);
        },
      },
      {
        method: "POST",
        path: "/csv-imports/*/commit",
        imports: true,
        run: ({ principal, id, body }) => this.commitImport(principal, id, booleanField(body, "skipInvalid") ?? false),
      },
      {
        method: "POST",
        path: "/csv-imports/*/undo",
        imports: true,
        run: ({ principal, id }) => this.undoImport(principal, id),
      },
    ];
  }

  private importSchema(): FieldRule[] | undefined {
    return this.imports.fields?.map(({ label: _label, ...rule }) => rule);
  }

  private createImportRequest(body: JsonObject): CreateCSVImportRequest {
    const mapping = stringMap(body.mapping);
    const schema = this.importSchema();
    return {
      filename: required(stringField(body, "filename")),
      csvContent: required(stringField(body, "csvContent")),
      previewLimit: IMPORT_PREVIEW_ROWS,
      ...(mapping && { mapping }),
      ...(schema && { schema }),
    };
  }

  private async readImport(principal: ApplicationPrincipal, id: string): Promise<JsonObject> {
    return this.importView(await this.app.imports.get(principal.organisationId, id, { limit: IMPORT_PREVIEW_ROWS }));
  }

  private importView(detail: ImportDetail): JsonObject {
    const labels = new Map(this.imports.fields?.map((field) => [field.name, field.label]));
    return {
      ...detail,
      headers: detail.headers ?? [],
      schema: (detail.schema ?? []).map((rule) => ({ ...rule, label: labels.get(rule.name) })),
      rows: (detail.rows ?? []).map((row) => ({ ...row, errors: row.errors ?? [] })),
    };
  }

  private async commitImport(principal: ApplicationPrincipal, id: string, skipInvalid: boolean): Promise<unknown> {
    const { imports } = this.app;
    const result = await imports.commit(principal.organisationId, id, { skipInvalid }).catch(async (error: unknown) => {
      const detail = await this.finishedImport(error, principal, id, "committed");
      return {
        importId: id,
        status: detail.status,
        committedRows: detail.validRows,
        skippedRows: detail.errorRows,
        committedAt: detail.committedAt,
      };
    });
    await this.handOverRows(principal, id);
    return result;
  }

  private async undoImport(principal: ApplicationPrincipal, id: string): Promise<unknown> {
    const result = await this.app.imports.undo(principal.organisationId, id).catch(async (error: unknown) => {
      const detail = await this.finishedImport(error, principal, id, "undone");
      return { importId: id, status: detail.status, undoneRows: detail.validRows, undoneAt: detail.undoneAt };
    });
    await handOver(() => this.imports.onUndone?.(principal, id));
    return result;
  }

  /** The import when Custd already moved it to `status`, so a failed handover can be retried. Else rethrows. */
  private async finishedImport(
    error: unknown,
    principal: ApplicationPrincipal,
    id: string,
    status: string,
  ): Promise<ImportDetail> {
    if (!(error instanceof CustdRequestError) || error.problem?.code !== "invalid_import_state") throw error;
    const detail = await this.app.imports.get(principal.organisationId, id, { limit: 1 });
    if (detail.status !== status) throw error;
    return detail;
  }

  private async handOverRows(principal: ApplicationPrincipal, id: string): Promise<void> {
    const { onCommitted } = this.imports;
    if (!onCommitted) return;
    for (let offset = 0; ; offset += IMPORT_BATCH_ROWS) {
      const page = await this.app.imports.get(principal.organisationId, id, {
        limit: IMPORT_BATCH_ROWS,
        offset: offset || undefined,
      });
      const rows = (page.rows ?? [])
        .filter((row) => row.valid)
        .map((row) => ({ rowNumber: row.rowNumber, values: row.mapped }));
      if (rows.length > 0) await handOver(() => onCommitted(principal, id, rows));
      if ((page.rows ?? []).length < IMPORT_BATCH_ROWS) return;
    }
  }
}

async function handOver(run: () => Promise<void> | void): Promise<void> {
  try {
    await run();
  } catch {
    throw new GatewayRefusal(500, "import_handler_failed");
  }
}

function holdsRole(principal: ApplicationPrincipal, role: string): boolean {
  return principal.role === role || principal.roles.includes(role);
}

function respond(status: number, value?: unknown): AppUserGatewayResponse {
  return {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
    body: value === undefined ? "" : JSON.stringify(value),
  };
}

function refusalFor(error: unknown): GatewayRefusal {
  if (error instanceof GatewayRefusal) return error;
  if (!(error instanceof CustdRequestError)) return new GatewayRefusal(502, "custd_unavailable");
  const code = error.problem?.code ?? "";
  const known = Object.keys(MESSAGES).includes(code) ? (code as AppUserGatewayErrorCode) : undefined;
  switch (error.status) {
    case 400:
    case 422:
      return new GatewayRefusal(error.status, known ?? "invalid_request");
    case 403:
      // Any other 403 is about the server's credential, not about the person.
      return code === "privilege_escalation_refused"
        ? new GatewayRefusal(403, code)
        : new GatewayRefusal(502, "custd_unavailable");
    case 404:
      return new GatewayRefusal(404, known ?? "not_found");
    case 409:
      return new GatewayRefusal(409, known ?? "conflict");
    case 429:
      return new GatewayRefusal(429, "rate_limited");
    default:
      return new GatewayRefusal(502, "custd_unavailable");
  }
}

function parseBody(body: string | Uint8Array | null | undefined, maxBytes: number): JsonObject {
  if (!body?.length) return {};
  const bytes = typeof body === "string" ? new TextEncoder().encode(body) : body;
  if (bytes.byteLength > maxBytes) throw new GatewayRefusal(413, "body_too_large");
  try {
    return object(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    throw invalid();
  }
}

function invalid(): GatewayRefusal {
  return new GatewayRefusal(400, "invalid_request");
}

function object(value: unknown): JsonObject {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw invalid();
  return value as JsonObject;
}

function required<T>(value: T | undefined): T {
  if (value === undefined) throw invalid();
  return value;
}

function stringField(body: JsonObject, name: string): string | undefined {
  const value = body[name] ?? undefined;
  if (value !== undefined && typeof value !== "string") throw invalid();
  return value;
}

function booleanField(body: JsonObject, name: string): boolean | undefined {
  const value = body[name] ?? undefined;
  if (value !== undefined && typeof value !== "boolean") throw invalid();
  return value;
}

function mapOf<T>(value: unknown, holds: (item: unknown) => item is T): Record<string, T> | undefined {
  if (value === undefined || value === null) return undefined;
  const map = object(value);
  if (!Object.values(map).every(holds)) throw invalid();
  return map as Record<string, T>;
}

const isString = (value: unknown): value is string => typeof value === "string";
const isBoolean = (value: unknown): value is boolean => typeof value === "boolean";

function stringMap(value: unknown): Record<string, string> | undefined {
  return mapOf(value, isString);
}

function roleFields(body: JsonObject): { role?: string; roles?: string[] } {
  const role = stringField(body, "role");
  const roles = body.roles ?? undefined;
  if (roles !== undefined && !(Array.isArray(roles) && roles.every(isString))) throw invalid();
  return { ...(role !== undefined && { role }), ...(roles !== undefined && { roles: roles as string[] }) };
}

function preferencesRequest(body: JsonObject): UpdatePreferencesRequest {
  return {
    quietHoursEnabled: required(booleanField(body, "quietHoursEnabled")),
    timezone: required(stringField(body, "timezone")),
    locale: stringField(body, "locale"),
    quietHoursStart: stringField(body, "quietHoursStart"),
    quietHoursEnd: stringField(body, "quietHoursEnd"),
    channelPrefs: mapOf(body.channelPrefs, isBoolean),
  };
}

function rowPatches(value: unknown): { rowNumber: number; values: Record<string, string> }[] {
  if (!Array.isArray(value)) throw invalid();
  return value.map((item) => {
    const patch = object(item);
    if (!Number.isSafeInteger(patch.rowNumber)) throw invalid();
    return { rowNumber: patch.rowNumber as number, values: required(stringMap(patch.values)) };
  });
}

function numberQuery(query: URLSearchParams, name: string): number | undefined {
  const value = query.get(name);
  if (!value) return undefined;
  if (!/^\d{1,9}$/.test(value)) throw invalid();
  return Number(value);
}

function booleanQuery(query: URLSearchParams, name: string): boolean | undefined {
  const value = query.get(name);
  if (!value) return undefined;
  if (value !== "true" && value !== "false") throw invalid();
  return value === "true";
}
