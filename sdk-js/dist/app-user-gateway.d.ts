import type { FieldRule } from "./admin-auth-project-calls.js";
import type { AppClient } from "./app-client.js";
import { type ApplicationPrincipal, type ApplicationTokenVerifier } from "./application-token-verifier.js";
/** Where the Custd React components expect the gateway. */
export declare const APP_USER_GATEWAY_PREFIX = "/api/custd";
declare const MESSAGES: {
    readonly unauthorized: "Sign in again to continue.";
    readonly sign_in_unavailable: "Sign-in could not be checked. Try again shortly.";
    readonly not_found: "Not found.";
    readonly body_too_large: "The request is too large.";
    readonly invalid_request: "The request is not valid.";
    readonly import_not_allowed: "Your role does not allow importing data.";
    readonly import_handler_failed: "The import was saved but the app could not finish it. Try again.";
    readonly conflict: "This was changed by someone else. Reload and try again.";
    readonly rate_limited: "Too many requests. Try again shortly.";
    readonly custd_unavailable: "This is unavailable right now. Try again shortly.";
    readonly organisation_not_found: "This organisation no longer exists.";
    readonly membership_not_found: "This person is no longer a member.";
    readonly invitation_not_found: "This invitation no longer exists.";
    readonly invitation_conflict: "This person is already a member or already invited.";
    readonly role_unknown: "This role does not exist.";
    readonly privilege_escalation_refused: "Your role does not allow this change.";
    readonly last_administrator_protected: "The last administrator cannot be changed or removed.";
    readonly import_not_found: "This import no longer exists.";
    readonly import_row_not_found: "This row no longer exists in the import.";
    readonly import_has_errors: "Fix or skip the rows with errors before importing.";
    readonly invalid_import_state: "This import can no longer be changed.";
    readonly invalid_csv_import: "This CSV file or its column mapping is not valid.";
};
export type AppUserGatewayErrorCode = keyof typeof MESSAGES;
/** One column people can import, checked by Custd. `label` is what the import screen shows. */
export type AppUserImportField = FieldRule & {
    label?: string;
};
/** One valid row of a committed import. `values` is keyed by field name. */
export type AppUserImportedRow = {
    rowNumber: number;
    values: Record<string, unknown>;
};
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
export type AppUserGatewayResponse = {
    status: number;
    headers: Record<string, string>;
    body: string;
};
/**
 * Gives a signed-in app user the Custd screens of their own organisation: organisations, team, inbox, notification
 * preferences, plan and CSV imports. Mount it in your app server under `APP_USER_GATEWAY_PREFIX`. The person,
 * environment and organisation always come from the verified token, never from the request, and only the routes below
 * exist.
 */
export declare class AppUserGateway {
    private readonly app;
    private readonly verifier;
    private readonly imports;
    private readonly routes;
    constructor(app: AppClient, config?: AppUserGatewayConfig);
    /** Answers one request. Never throws: a refusal or failure is a response with `{ error, message }`. */
    handle(request: AppUserGatewayRequest): Promise<AppUserGatewayResponse>;
    private match;
    private authenticate;
    private mayImport;
    private teamRoutes;
    private personalRoutes;
    private importRoutes;
    private importSchema;
    private createImportRequest;
    private readImport;
    private importView;
    private commitImport;
    private undoImport;
    /** The import when Custd already moved it to `status`, so a failed handover can be retried. Else rethrows. */
    private finishedImport;
    private handOverRows;
}
export {};
