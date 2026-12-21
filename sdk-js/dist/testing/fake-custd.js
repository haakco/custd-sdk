// An in-memory Custd for app tests: the hosted app discovery file and a PKCE sign-in. It answers
// at the wire level (`handle`, for a browser route interceptor) and as a `fetch` (for the SDK's own
// clients), and records every request, tracked event and captured error.
import { HOSTED_APP_CAPABILITIES, HOSTED_APP_DISCOVERY_PATH, } from "../hosted-app.js";
import { FakeCustdProblem } from "./fake-results.js";
export const FAKE_CUSTD_ORIGIN = "https://app.custd.test";
export const FAKE_CUSTD_SITE_KEY = "site_pk_fake";
export const FAKE_CUSTD_API_PATH = "/__custd";
export const FAKE_CUSTD_AUTH_PATH = "/__auth";
const json = (status, body, headers = {}) => ({
    status,
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
});
function lowercaseHeaders(headers) {
    return Object.fromEntries(Object.entries(headers).map(([name, value]) => [name.toLowerCase(), value]));
}
function parseJson(body) {
    if (!body)
        return undefined;
    try {
        return JSON.parse(body);
    }
    catch {
        return undefined;
    }
}
/** Sign-in storage held in memory, for tests that have no `sessionStorage`. */
export function memorySignInStorage() {
    const items = new Map();
    return {
        getItem: (key) => items.get(key) ?? null,
        setItem: (key, value) => {
            items.set(key, value);
        },
        removeItem: (key) => {
            items.delete(key);
        },
    };
}
/** Signs `user` in through the real PKCE flow of `signIn`, against the fake's authorize and token endpoints. */
export async function signInWithFake(fake, signIn, user) {
    const start = await signIn.startSignIn();
    const completion = await signIn.completeSignIn(fake.authorize(start.authorizationUrl, user));
    return completion.session;
}
export class FakeCustd {
    constructor(options = {}) {
        /** Every request the fake answered, oldest first. */
        this.requests = [];
        /** Every event the hosted app tracked, oldest first. Page views appear as `page-view`. */
        this.trackedEvents = [];
        /** Every error the hosted app captured, oldest first. */
        this.capturedErrors = [];
        this.codes = new Map();
        this.sequence = 0;
        this.userCount = 0;
        /** The fake as a `fetch`, for the SDK's clients. */
        this.fetch = async (input, init) => {
            const request = new Request(input, init);
            const headers = {};
            request.headers.forEach((value, name) => {
                headers[name] = value;
            });
            const text = request.method === "GET" || request.method === "HEAD" ? "" : await request.text();
            const answer = this.handle({ method: request.method, url: request.url, headers, body: text === "" ? null : text });
            return new Response(answer.body ?? null, { status: answer.status, headers: answer.headers });
        };
        this.origin = (options.origin ?? FAKE_CUSTD_ORIGIN).replace(/\/+$/, "");
        this.apiBaseUrl = `${this.origin}${FAKE_CUSTD_API_PATH}`;
        this.siteKey = options.siteKey ?? FAKE_CUSTD_SITE_KEY;
        this.clientId = options.clientId ?? "custd-fake-app";
        this.capabilities = options.capabilities ?? Object.values(HOSTED_APP_CAPABILITIES);
    }
    discovery() {
        return {
            apiBaseUrl: this.apiBaseUrl,
            host: new URL(this.origin).host,
            siteUuid: "00000000-0000-4000-8000-000000000001",
            browserKey: this.siteKey,
            environment: "test",
            capabilities: [...this.capabilities],
            identityMode: "cookieless",
            allowedOrigins: [this.origin],
            pageViewSchemaVersion: "1.0.0",
            signIn: {
                issuer: this.origin,
                authorizationEndpoint: `${this.origin}${FAKE_CUSTD_AUTH_PATH}/authorize`,
                tokenEndpoint: `${this.origin}${FAKE_CUSTD_AUTH_PATH}/token`,
                clientId: this.clientId,
                audience: "custd-fake-app",
                redirectUri: `${this.origin}/auth/callback`,
            },
        };
    }
    /** Options for `startHostedApp` (or `CustdHostedAppProvider`) that reach this fake. */
    hostedAppOptions() {
        return {
            discoveryUrl: `${this.origin}${HOSTED_APP_DISCOVERY_PATH}`,
            fetch: this.fetch,
            signInStorage: memorySignInStorage(),
            createTracker: () => this.recordingTracker(),
            startErrorCapture: () => ({ client: this.recordingErrorCapture(), uninstall: () => { } }),
        };
    }
    // The tracker and error capture record what the app hands them and touch no page globals.
    recordingTracker() {
        const record = async (eventTypeSlug, payload) => {
            this.trackedEvents.push(payload === undefined ? { eventTypeSlug } : { eventTypeSlug, payload });
        };
        return {
            track: record,
            trackPageView: () => record("page-view"),
            installSpaTracking: () => { },
            setConsent: () => { },
            flush: async () => { },
            close: () => { },
        };
    }
    recordingErrorCapture() {
        return {
            captureException: async (request) => {
                const exceptionType = request.error instanceof Error ? request.error.name : "Error";
                this.capturedErrors.push({
                    exceptionType,
                    ...(request.mode ? { mode: request.mode } : {}),
                    ...(request.correlationId ? { correlationId: request.correlationId } : {}),
                });
                return { outcome: "accepted" };
            },
        };
    }
    /** Approves a sign-in as `user` (a new user when absent) and returns the redirect back to the app. */
    authorize(authorizationUrl, user) {
        const url = new URL(authorizationUrl);
        const code = this.token();
        this.userCount += 1;
        this.codes.set(code, user ?? `user-${this.userCount}`);
        const back = new URL(url.searchParams.get("redirect_uri") ?? `${this.origin}/auth/callback`);
        back.searchParams.set("code", code);
        back.searchParams.set("state", url.searchParams.get("state") ?? "");
        return back.toString();
    }
    /** Answers one request, as a browser route interceptor hands it over. */
    handle(raw) {
        const url = new URL(raw.url);
        const request = {
            ...raw,
            headers: lowercaseHeaders(raw.headers),
            path: url.pathname.startsWith(FAKE_CUSTD_API_PATH)
                ? url.pathname.slice(FAKE_CUSTD_API_PATH.length)
                : url.pathname,
            json: parseJson(raw.body),
        };
        this.requests.push(request);
        try {
            if (url.pathname === HOSTED_APP_DISCOVERY_PATH)
                return json(200, this.discovery());
            if (url.pathname.startsWith(FAKE_CUSTD_AUTH_PATH))
                return this.auth(request, url);
            return json(404, { code: "not_found" });
        }
        catch (error) {
            if (!(error instanceof FakeCustdProblem))
                throw error;
            return json(error.status, { status: error.status, code: error.code, title: error.code });
        }
    }
    auth(request, url) {
        if (url.pathname.endsWith("/authorize")) {
            return { status: 302, headers: { location: this.authorize(url.toString()) } };
        }
        const form = new URLSearchParams(request.body ?? "");
        const code = form.get("code") ?? "";
        const user = this.codes.get(code) ?? form.get("refresh_token")?.replace(/^refresh-/, "");
        this.codes.delete(code);
        if (!user)
            return json(400, { error: "invalid_grant" });
        return json(200, {
            access_token: user,
            token_type: "Bearer",
            expires_in: 3600,
            refresh_token: `refresh-${user}`,
            scope: "openid profile offline_access",
        });
    }
    token() {
        this.sequence += 1;
        return `fake${this.sequence}`.padStart(43, "A");
    }
}
