// Shared DTOs, problem codes and link helpers for app items. Link tokens travel only in the
// Authorization header: never in a URL, a log line or an error message.
import { APP_ALERT_ERROR_CODES } from "./app-alerts.js";
export const APP_ITEM_SITE_KEY_HEADER = "X-Custd-Site-Key";
/** Carries the signed-in user's access token beside the link token. */
export const APP_ITEM_USER_TOKEN_HEADER = "X-Custd-User-Token";
export const APP_ITEM_OWNERSHIPS = {
    unowned: "unowned",
    yours: "yours",
    other: "other",
};
export const APP_ITEM_KINDS = {
    measurementProject: "measurement_project",
    linkCollection: "link_collection",
    uncertaintyModel: "uncertainty_model",
    plan: "plan",
};
export const APP_LINK_ROLES = {
    owner: "owner",
    share: "share",
};
export const APP_MEASUREMENT_PROJECT_KINDS = {
    deadlineForecast: "deadline_forecast",
    runwayForecast: "runway_forecast",
};
export const APP_FORECAST_METHODS = {
    bootstrapQuantile: "bootstrap_quantile",
    bayesianLinearRegression: "bayesian_linear_regression",
    seasonal7Day: "seasonal_7_day",
};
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
};
export class AppItemError extends Error {
    constructor(
    /** HTTP status; null when no answer arrived. */
    status, code, problem) {
        super(`custd: app item request failed [status=${status ?? "none"} code=${code}]`);
        this.status = status;
        this.code = code;
        this.problem = problem;
        this.name = "AppItemError";
    }
    /** The user must sign in (again): their access token was refused, or none was sent. */
    get signInNeeded() {
        return this.code === APP_ITEM_ERROR_CODES.userRefused || this.code === APP_ITEM_ERROR_CODES.signInRequired;
    }
    /** Alert email needs a verified address: the signed-in user must verify one first. */
    get verifiedEmailNeeded() {
        return this.code === APP_ALERT_ERROR_CODES.noVerifiedEmail;
    }
    /** Retrying cannot help: the link, key or request itself was refused. */
    get terminal() {
        return (this.status !== null && this.status >= 400 && this.status < 500 && this.status !== 408 && this.status !== 429);
    }
}
// ---- Links ----
/** A link token is 32 random bytes as unpadded base64url. */
const LINK_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
/**
 * The owner page: the token sits in the fragment, which browsers never send to a server, so no
 * request log or page view records it.
 */
export function appItemOwnerUrl(parts) {
    return `https://${parts.host}/edit/${encodeURIComponent(parts.kindPath)}#${parts.token}`;
}
/** The read-only share page. A share token may sit in the path because it only reads. */
export function appItemShareUrl(parts) {
    return `https://${parts.host}/${encodeURIComponent(parts.kindPath)}/${parts.token}`;
}
/** Reads a pasted owner URL, share URL or bare token. Returns null when it holds no link token. */
export function parseAppItemLink(input) {
    const value = input.trim();
    if (LINK_TOKEN_PATTERN.test(value))
        return { token: value };
    let url;
    try {
        url = new URL(value);
    }
    catch {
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
