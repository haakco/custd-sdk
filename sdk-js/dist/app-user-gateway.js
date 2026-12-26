import { ApplicationTokenKeysUnavailableError, ApplicationTokenRefusedError, } from "./application-token-verifier.js";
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
};
class GatewayRefusal extends Error {
    constructor(status, code) {
        super(code);
        this.status = status;
        this.code = code;
    }
}
/**
 * Gives a signed-in app user the Custd screens of their own organisation: organisations, team, inbox, notification
 * preferences, plan and CSV imports. Mount it in your app server under `APP_USER_GATEWAY_PREFIX`. The person,
 * environment and organisation always come from the verified token, never from the request, and only the routes below
 * exist.
 */
export class AppUserGateway {
    constructor(app, config = {}) {
        this.app = app;
        this.verifier = config.verifier ?? app.verifier();
        this.imports = config.imports ?? {};
        this.routes = [...this.teamRoutes(), ...this.personalRoutes(), ...this.importRoutes()];
    }
    /** Answers one request. Never throws: a refusal or failure is a response with `{ error, message }`. */
    async handle(request) {
        try {
            const { route, id } = this.match(request.method, request.path);
            const principal = await this.authenticate(request.bearerToken);
            if (route.imports && !this.mayImport(principal))
                throw new GatewayRefusal(403, "import_not_allowed");
            const body = parseBody(request.body, route.maxBodyBytes ?? MAX_BODY_BYTES);
            const result = await route.run({ principal, id, query: new URLSearchParams(request.query), body });
            return result === undefined ? respond(204) : respond(route.status ?? 200, result);
        }
        catch (error) {
            const refusal = refusalFor(error);
            return respond(refusal.status, { error: refusal.code, message: MESSAGES[refusal.code] });
        }
    }
    match(method, path) {
        const segments = path.split("/").slice(1);
        for (const route of this.routes) {
            const pattern = route.path.split("/").slice(1);
            if (route.method !== method.toUpperCase() || pattern.length !== segments.length)
                continue;
            const matches = pattern.every((part, index) => part === "*" ? IDENTIFIER.test(segments[index]) : part === segments[index]);
            if (matches)
                return { route, id: segments[pattern.indexOf("*")] ?? "" };
        }
        throw new GatewayRefusal(404, "not_found");
    }
    async authenticate(token) {
        if (!token)
            throw new GatewayRefusal(401, "unauthorized");
        try {
            return await this.verifier.verify(token);
        }
        catch (error) {
            if (error instanceof ApplicationTokenRefusedError)
                throw new GatewayRefusal(401, "unauthorized");
            if (error instanceof ApplicationTokenKeysUnavailableError)
                throw new GatewayRefusal(503, "sign_in_unavailable");
            throw error;
        }
    }
    mayImport(principal) {
        const { permissions = [] } = this.imports;
        const roles = this.imports.roles ?? (permissions.length > 0 ? [] : DEFAULT_IMPORT_ROLES);
        return (permissions.some((permission) => principal.permissions.includes(permission)) ||
            roles.some((role) => holdsRole(principal, role)));
    }
    teamRoutes() {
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
                    if (!holdsRole(principal, ADMINISTRATOR_ROLE))
                        throw new GatewayRefusal(403, "privilege_escalation_refused");
                    await teams.revokeInvitation(principal.organisationId, id);
                },
            },
            {
                method: "PUT",
                path: "/team/members/*/roles",
                run: ({ principal, id, body }) => teams.updateMemberRoles(principal.organisationId, id, {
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
    personalRoutes() {
        const { inbox, entitlements } = this.app;
        return [
            {
                method: "GET",
                path: "/notifications/inbox",
                run: ({ principal, query }) => inbox.list(principal.subject, {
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
    importRoutes() {
        const { imports } = this.app;
        return [
            {
                method: "POST",
                path: "/csv-imports",
                imports: true,
                maxBodyBytes: MAX_IMPORT_BODY_BYTES,
                status: 201,
                run: async ({ principal, body }) => this.importView(await imports.create(principal.organisationId, this.createImportRequest(body))),
            },
            {
                method: "GET",
                path: "/csv-imports/*",
                imports: true,
                run: async ({ principal, id, query }) => this.importView(await imports.get(principal.organisationId, id, {
                    limit: numberQuery(query, "limit") ?? IMPORT_PREVIEW_ROWS,
                    offset: numberQuery(query, "offset"),
                    onlyErrors: booleanQuery(query, "onlyErrors"),
                })),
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
    importSchema() {
        return this.imports.fields?.map(({ label: _label, ...rule }) => rule);
    }
    createImportRequest(body) {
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
    async readImport(principal, id) {
        return this.importView(await this.app.imports.get(principal.organisationId, id, { limit: IMPORT_PREVIEW_ROWS }));
    }
    importView(detail) {
        const labels = new Map(this.imports.fields?.map((field) => [field.name, field.label]));
        return {
            ...detail,
            headers: detail.headers ?? [],
            schema: (detail.schema ?? []).map((rule) => ({ ...rule, label: labels.get(rule.name) })),
            rows: (detail.rows ?? []).map((row) => ({ ...row, errors: row.errors ?? [] })),
        };
    }
    async commitImport(principal, id, skipInvalid) {
        const { imports } = this.app;
        const result = await imports.commit(principal.organisationId, id, { skipInvalid }).catch(async (error) => {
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
    async undoImport(principal, id) {
        const result = await this.app.imports.undo(principal.organisationId, id).catch(async (error) => {
            const detail = await this.finishedImport(error, principal, id, "undone");
            return { importId: id, status: detail.status, undoneRows: detail.validRows, undoneAt: detail.undoneAt };
        });
        await handOver(() => this.imports.onUndone?.(principal, id));
        return result;
    }
    /** The import when Custd already moved it to `status`, so a failed handover can be retried. Else rethrows. */
    async finishedImport(error, principal, id, status) {
        if (!(error instanceof CustdRequestError) || error.problem?.code !== "invalid_import_state")
            throw error;
        const detail = await this.app.imports.get(principal.organisationId, id, { limit: 1 });
        if (detail.status !== status)
            throw error;
        return detail;
    }
    async handOverRows(principal, id) {
        const { onCommitted } = this.imports;
        if (!onCommitted)
            return;
        for (let offset = 0;; offset += IMPORT_BATCH_ROWS) {
            const page = await this.app.imports.get(principal.organisationId, id, {
                limit: IMPORT_BATCH_ROWS,
                offset: offset || undefined,
            });
            const rows = (page.rows ?? [])
                .filter((row) => row.valid)
                .map((row) => ({ rowNumber: row.rowNumber, values: row.mapped }));
            if (rows.length > 0)
                await handOver(() => onCommitted(principal, id, rows));
            if ((page.rows ?? []).length < IMPORT_BATCH_ROWS)
                return;
        }
    }
}
async function handOver(run) {
    try {
        await run();
    }
    catch {
        throw new GatewayRefusal(500, "import_handler_failed");
    }
}
function holdsRole(principal, role) {
    return principal.role === role || principal.roles.includes(role);
}
function respond(status, value) {
    return {
        status,
        headers: { "content-type": "application/json", "cache-control": "no-store" },
        body: value === undefined ? "" : JSON.stringify(value),
    };
}
function refusalFor(error) {
    if (error instanceof GatewayRefusal)
        return error;
    if (!(error instanceof CustdRequestError))
        return new GatewayRefusal(502, "custd_unavailable");
    const code = error.problem?.code ?? "";
    const known = Object.keys(MESSAGES).includes(code) ? code : undefined;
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
function parseBody(body, maxBytes) {
    if (!body?.length)
        return {};
    const bytes = typeof body === "string" ? new TextEncoder().encode(body) : body;
    if (bytes.byteLength > maxBytes)
        throw new GatewayRefusal(413, "body_too_large");
    try {
        return object(JSON.parse(new TextDecoder().decode(bytes)));
    }
    catch {
        throw invalid();
    }
}
function invalid() {
    return new GatewayRefusal(400, "invalid_request");
}
function object(value) {
    if (typeof value !== "object" || value === null || Array.isArray(value))
        throw invalid();
    return value;
}
function required(value) {
    if (value === undefined)
        throw invalid();
    return value;
}
function stringField(body, name) {
    const value = body[name] ?? undefined;
    if (value !== undefined && typeof value !== "string")
        throw invalid();
    return value;
}
function booleanField(body, name) {
    const value = body[name] ?? undefined;
    if (value !== undefined && typeof value !== "boolean")
        throw invalid();
    return value;
}
function mapOf(value, holds) {
    if (value === undefined || value === null)
        return undefined;
    const map = object(value);
    if (!Object.values(map).every(holds))
        throw invalid();
    return map;
}
const isString = (value) => typeof value === "string";
const isBoolean = (value) => typeof value === "boolean";
function stringMap(value) {
    return mapOf(value, isString);
}
function roleFields(body) {
    const role = stringField(body, "role");
    const roles = body.roles ?? undefined;
    if (roles !== undefined && !(Array.isArray(roles) && roles.every(isString)))
        throw invalid();
    return { ...(role !== undefined && { role }), ...(roles !== undefined && { roles: roles }) };
}
function preferencesRequest(body) {
    return {
        quietHoursEnabled: required(booleanField(body, "quietHoursEnabled")),
        timezone: required(stringField(body, "timezone")),
        locale: stringField(body, "locale"),
        quietHoursStart: stringField(body, "quietHoursStart"),
        quietHoursEnd: stringField(body, "quietHoursEnd"),
        channelPrefs: mapOf(body.channelPrefs, isBoolean),
    };
}
function rowPatches(value) {
    if (!Array.isArray(value))
        throw invalid();
    return value.map((item) => {
        const patch = object(item);
        if (!Number.isSafeInteger(patch.rowNumber))
            throw invalid();
        return { rowNumber: patch.rowNumber, values: required(stringMap(patch.values)) };
    });
}
function numberQuery(query, name) {
    const value = query.get(name);
    if (!value)
        return undefined;
    if (!/^\d{1,9}$/.test(value))
        throw invalid();
    return Number(value);
}
function booleanQuery(query, name) {
    const value = query.get(name);
    if (!value)
        return undefined;
    if (value !== "true" && value !== "false")
        throw invalid();
    return value === "true";
}
