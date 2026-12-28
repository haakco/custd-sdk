import { openAppAccountSettings } from "./app-account.js";
export const SIGN_IN_STATUSES = {
    signedOut: "signed_out",
    signingIn: "signing_in",
    signedIn: "signed_in",
    error: "error",
};
export const SIGN_IN_ERROR_CODES = {
    invalidDiscovery: "invalid_discovery",
    missingPendingSignIn: "missing_pending_sign_in",
    stateMismatch: "state_mismatch",
    issuerMismatch: "issuer_mismatch",
    authorizationDenied: "authorization_denied",
    missingCode: "missing_code",
    tokenRequestFailed: "token_request_failed",
    invalidTokenResponse: "invalid_token_response",
    noRefreshToken: "no_refresh_token",
    sessionChanged: "session_changed",
};
export class SignInError extends Error {
    /** @param oauthError OAuth `error` value from the authorization server, when it sent one. */
    constructor(code, message, oauthError, status) {
        super(`custd: ${message}`);
        this.code = code;
        this.oauthError = oauthError;
        this.status = status;
        this.name = "SignInError";
    }
}
/**
 * `email` needs Custd with the OIDC standard claims and a reconciled application client; an older client
 * refuses it as `invalid_scope`. Add `phone` or `address` only when the application needs them.
 */
export const DEFAULT_SIGN_IN_SCOPES = ["openid", "profile", "email", "offline_access"];
const STORAGE_PREFIX = "custd:sign-in";
const EXPIRY_SKEW_MS = 30000;
const RANDOM_BYTES = 32;
const PENDING_TTL_MS = 30 * 60 * 1000;
const MAX_PENDING_SIGN_INS = 8;
/** Longer than a refresh takes, short enough that a stuck tab does not hold up the others. */
const REFRESH_LOCK_WAIT_MS = 10000;
/**
 * Hosted settings sends a person back with this query parameter when managing their sign-in methods
 * needs a fresh sign-in. `restore()` then signs them in and reopens settings on the same page.
 */
const ACCOUNT_SIGN_IN_PARAM = "custd_account";
const ACCOUNT_SIGN_IN_AGAIN = "sign_in_again";
/** Reads and validates the sign-in endpoints from a discovery document. */
export function signInConfigFromDiscovery(document, options) {
    const signIn = document.signIn;
    if (!signIn) {
        throw new SignInError(SIGN_IN_ERROR_CODES.invalidDiscovery, "discovery document has no signIn section");
    }
    const config = {
        issuer: signIn.issuer,
        authorizationEndpoint: signIn.authorizationEndpoint,
        tokenEndpoint: signIn.tokenEndpoint,
        clientId: signIn.clientId,
        redirectUri: options.redirectUri,
    };
    if (signIn.endSessionEndpoint)
        config.endSessionEndpoint = signIn.endSessionEndpoint;
    if (signIn.postLogoutRedirectUri)
        config.postLogoutRedirectUri = signIn.postLogoutRedirectUri;
    if (signIn.audience)
        config.audience = signIn.audience;
    if (options.scopes)
        config.scopes = options.scopes;
    validateEndpoints(config);
    return config;
}
/** RFC 7636 S256 challenge: base64url(SHA-256(verifier)) without padding. */
export async function createSignInCodeChallenge(codeVerifier) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(codeVerifier));
    return base64Url(new Uint8Array(digest));
}
export class BrowserSignIn {
    constructor(config) {
        this.listeners = new Set();
        this.ownPendingStates = new Set();
        this.completion = null;
        this.refresh = null;
        this.listeningToStorage = false;
        this.onStorageEvent = (event) => {
            if (event.key !== null && event.key !== this.storageKey("session"))
                return;
            this.syncFromStorage();
        };
        validateEndpoints(config);
        const { storage, fetch: fetchImpl, now, navigate, openAccountSettings, ...endpoints } = config;
        this.config = endpoints;
        this.storage = storage ?? defaultStorage();
        this.fetchImpl = fetchImpl ?? ((input, init) => globalThis.fetch(input, init));
        this.now = now ?? Date.now;
        this.navigate = navigate ?? ((url) => window.location.assign(url));
        this.openAccountSettings = openAccountSettings ?? openAppAccountSettings;
        this.state = this.initialState();
    }
    /** Current state for UI bindings; replaced (never mutated) on each change. */
    getState() {
        return this.state;
    }
    subscribe(listener) {
        this.listeners.add(listener);
        this.ensureStorageListener();
        return () => {
            this.listeners.delete(listener);
            if (this.listeners.size === 0)
                this.removeStorageListener();
        };
    }
    ensureStorageListener() {
        if (this.listeningToStorage || typeof window === "undefined")
            return;
        if (!isSharedLocalStorage(this.storage))
            return;
        window.addEventListener("storage", this.onStorageEvent);
        this.listeningToStorage = true;
    }
    removeStorageListener() {
        if (!this.listeningToStorage || typeof window === "undefined")
            return;
        window.removeEventListener("storage", this.onStorageEvent);
        this.listeningToStorage = false;
    }
    syncFromStorage() {
        const next = this.currentSession();
        if (!next) {
            if (this.state.status !== SIGN_IN_STATUSES.signedOut) {
                this.setState({ status: SIGN_IN_STATUSES.signedOut });
            }
            return;
        }
        if (this.state.status === SIGN_IN_STATUSES.signedIn && sameSession(this.state.session, next))
            return;
        this.setState({ status: SIGN_IN_STATUSES.signedIn, session: next });
    }
    /** Stored session, or null. It may be expired; use `restore` to refresh it. */
    currentSession() {
        const stored = readJson(this.storage, this.storageKey("session"));
        return isSession(stored) ? stored : null;
    }
    /** Creates and stores PKCE state, and returns the authorize URL. */
    async startSignIn(options = {}) {
        const pending = {
            state: randomToken(),
            codeVerifier: randomToken(),
            returnTo: safeReturnTo(options.returnTo ?? currentPath(), this.config.redirectUri),
            createdAtMs: this.now(),
        };
        if (options.openAccountSettings)
            pending.openAccountSettings = true;
        this.storePending(pending);
        const url = new URL(this.config.authorizationEndpoint);
        url.searchParams.set("response_type", "code");
        url.searchParams.set("client_id", this.config.clientId);
        url.searchParams.set("redirect_uri", this.config.redirectUri);
        url.searchParams.set("scope", this.scopes().join(" "));
        url.searchParams.set("state", pending.state);
        url.searchParams.set("code_challenge", await createSignInCodeChallenge(pending.codeVerifier));
        url.searchParams.set("code_challenge_method", "S256");
        if (this.config.audience)
            url.searchParams.set("audience", this.config.audience);
        const organisationId = options.organisationId?.trim();
        if (organisationId)
            url.searchParams.set("organisation_id", organisationId);
        if (options.prompt)
            url.searchParams.set("prompt", options.prompt);
        return { authorizationUrl: url.toString() };
    }
    /** Starts sign-in and sends the browser to the authorization endpoint. */
    async signIn(options = {}) {
        this.setState({ status: SIGN_IN_STATUSES.signingIn });
        try {
            const start = await this.startSignIn(options);
            this.navigate(start.authorizationUrl);
        }
        catch (error) {
            this.setState({ status: SIGN_IN_STATUSES.error, error: toSignInError(error) });
            throw error;
        }
    }
    /** Validates the redirect and exchanges its code. Pending state is single-use. */
    completeSignIn(callbackUrl) {
        this.completion ?? (this.completion = this.exchangeCallback(callbackUrl).finally(() => {
            this.completion = null;
        }));
        return this.completion;
    }
    /** Exchanges the stored refresh token. Concurrent calls share one request. */
    refreshSession() {
        this.refresh ?? (this.refresh = this.exchangeRefreshToken().finally(() => {
            this.refresh = null;
        }));
        return this.refresh;
    }
    /**
     * Settles state on page load: completes a sign-in redirect when `url` is the
     * redirect URI, otherwise reads the stored session and refreshes it if expired.
     */
    async restore(url = currentHref()) {
        const settingsReturn = accountSignInReturn(url);
        if (settingsReturn !== null) {
            try {
                await this.signIn({ returnTo: settingsReturn, openAccountSettings: true });
            }
            catch {
                // signIn has already published the error state.
            }
            return { state: this.state };
        }
        if (this.isPendingCallback(url)) {
            this.setState({ status: SIGN_IN_STATUSES.signingIn });
            try {
                const completion = await this.completeSignIn(url);
                if (completion.openAccountSettings && (await this.reopenAccountSettings(completion))) {
                    return { state: this.state };
                }
                return { state: this.state, returnTo: completion.returnTo };
            }
            catch (error) {
                this.setState({ status: SIGN_IN_STATUSES.error, error: toSignInError(error) });
                return { state: this.state };
            }
        }
        const session = this.currentSession();
        if (session && session.expiresAtMs - EXPIRY_SKEW_MS <= this.now() && session.refreshToken) {
            try {
                await this.refreshSession();
            }
            catch (error) {
                const latest = this.currentSession();
                if (latest && !sameSession(session, latest) && this.isLiveSession(latest)) {
                    if (this.state.status !== SIGN_IN_STATUSES.signedIn || !sameSession(this.state.session, latest)) {
                        this.setState({ status: SIGN_IN_STATUSES.signedIn, session: latest });
                    }
                }
                else {
                    this.setState({ status: SIGN_IN_STATUSES.error, error: toSignInError(error) });
                }
            }
        }
        else if (!session || session.expiresAtMs <= this.now()) {
            this.clearSession();
        }
        return { state: this.state };
    }
    /**
     * Clears local sign-in state. When the provider has an end-session endpoint,
     * sends the browser there and returns its URL.
     */
    signOut(options = {}) {
        const idToken = this.currentSession()?.idToken;
        this.clearPendingSignIns();
        this.clearSession();
        if (!this.config.endSessionEndpoint)
            return {};
        const url = new URL(this.config.endSessionEndpoint);
        url.searchParams.set("client_id", this.config.clientId);
        if (idToken)
            url.searchParams.set("id_token_hint", idToken);
        const postLogoutRedirectUri = options.postLogoutRedirectUri ?? this.config.postLogoutRedirectUri;
        if (postLogoutRedirectUri)
            url.searchParams.set("post_logout_redirect_uri", postLogoutRedirectUri);
        const endSessionUrl = url.toString();
        this.navigate(endSessionUrl);
        return { endSessionUrl };
    }
    initialState() {
        if (this.isPendingCallback(currentHref()))
            return { status: SIGN_IN_STATUSES.signingIn };
        const session = this.currentSession();
        return session ? { status: SIGN_IN_STATUSES.signedIn, session } : { status: SIGN_IN_STATUSES.signedOut };
    }
    async exchangeCallback(callbackUrl) {
        const params = new URL(callbackUrl).searchParams;
        const callbackState = params.get("state");
        const pending = this.takePending(callbackState);
        if (!pending) {
            if (this.hasAnyPending()) {
                this.clearPendingOnMismatch();
                throw new SignInError(SIGN_IN_ERROR_CODES.stateMismatch, "sign-in state does not match; the redirect was refused");
            }
            throw new SignInError(SIGN_IN_ERROR_CODES.missingPendingSignIn, "no sign-in is in progress in this tab");
        }
        if (callbackState !== pending.state) {
            throw new SignInError(SIGN_IN_ERROR_CODES.stateMismatch, "sign-in state does not match; the redirect was refused");
        }
        const issuer = params.get("iss");
        if (issuer !== null && issuer !== this.config.issuer) {
            throw new SignInError(SIGN_IN_ERROR_CODES.issuerMismatch, "sign-in redirect came from an unexpected issuer");
        }
        const oauthError = params.get("error");
        if (oauthError !== null) {
            throw new SignInError(SIGN_IN_ERROR_CODES.authorizationDenied, "sign-in was not completed", oauthError);
        }
        const code = params.get("code");
        if (!code)
            throw new SignInError(SIGN_IN_ERROR_CODES.missingCode, "sign-in redirect has no code");
        const session = await this.requestTokens({
            grant_type: "authorization_code",
            code,
            redirect_uri: this.config.redirectUri,
            client_id: this.config.clientId,
            code_verifier: pending.codeVerifier,
        });
        this.saveSession(session);
        return { session, returnTo: pending.returnTo, openAccountSettings: pending.openAccountSettings === true };
    }
    /** Opens settings after the sign-in it asked for; a refusal leaves the person on the app page. */
    async reopenAccountSettings(completion) {
        try {
            await this.openAccountSettings({
                issuer: this.config.issuer,
                accessToken: completion.session.accessToken,
                returnPath: completion.returnTo,
                fetch: this.fetchImpl,
            });
            return true;
        }
        catch {
            return false;
        }
    }
    async exchangeRefreshToken() {
        const before = this.currentSession();
        const refreshToken = before?.refreshToken;
        if (!before || !refreshToken) {
            throw new SignInError(SIGN_IN_ERROR_CODES.noRefreshToken, "session has no refresh token");
        }
        return this.withRefreshLock(async () => {
            const latest = this.sameAccountAs(before);
            if (this.wasRefreshedElsewhere(before, latest)) {
                this.setState({ status: SIGN_IN_STATUSES.signedIn, session: latest });
                return latest;
            }
            return this.requestRefresh(latest, latest.refreshToken ?? refreshToken);
        });
    }
    /**
     * One refresh at a time across the tabs that share this session, because a refresh token used twice
     * ends the session. Refreshes without the lock when the browser has none or it is not free in time.
     */
    async withRefreshLock(run) {
        const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
        if (!locks || !isSharedLocalStorage(this.storage))
            return run();
        let started = false;
        try {
            return await locks.request(`${this.storageKey("session")}:refresh`, { signal: AbortSignal.timeout(REFRESH_LOCK_WAIT_MS) }, () => {
                started = true;
                return run();
            });
        }
        catch (error) {
            if (started)
                throw error;
            return run();
        }
    }
    /** The stored session, refused when it ended or changed account since `initial` was read. */
    sameAccountAs(initial) {
        const latest = this.currentSession();
        if (!latest) {
            this.setState({ status: SIGN_IN_STATUSES.signedOut });
            throw new SignInError(SIGN_IN_ERROR_CODES.sessionChanged, "session ended during refresh");
        }
        if (!sameAccountSession(initial, latest)) {
            if (this.isLiveSession(latest)) {
                this.setState({ status: SIGN_IN_STATUSES.signedIn, session: latest });
            }
            throw new SignInError(SIGN_IN_ERROR_CODES.sessionChanged, "session account changed during refresh");
        }
        return latest;
    }
    async requestRefresh(initial, refreshToken) {
        try {
            const session = await this.requestTokens({ grant_type: "refresh_token", refresh_token: refreshToken, client_id: this.config.clientId }, refreshToken, initial.idToken);
            this.sameAccountAs(initial);
            this.saveSession(session);
            return session;
        }
        catch (error) {
            if (isInvalidGrantSignInError(error)) {
                const latest = this.currentSession();
                if (latest && sameAccountSession(initial, latest) && this.wasRefreshedElsewhere(initial, latest)) {
                    this.setState({ status: SIGN_IN_STATUSES.signedIn, session: latest });
                    return latest;
                }
                if (!latest) {
                    this.setState({ status: SIGN_IN_STATUSES.signedOut });
                }
                else if (!sameAccountSession(initial, latest)) {
                    if (this.isLiveSession(latest)) {
                        this.setState({ status: SIGN_IN_STATUSES.signedIn, session: latest });
                    }
                }
                else if (latest.refreshToken === refreshToken) {
                    this.clearSession();
                }
            }
            throw error;
        }
    }
    isLiveSession(session) {
        return Boolean(session.accessToken) && session.expiresAtMs - EXPIRY_SKEW_MS > this.now();
    }
    wasRefreshedElsewhere(attempted, latest) {
        if (!this.isLiveSession(latest))
            return false;
        if (latest.refreshToken && latest.refreshToken !== attempted.refreshToken)
            return true;
        return latest.accessToken !== attempted.accessToken;
    }
    async requestTokens(form, previousRefreshToken, previousIdToken) {
        const response = await this.fetchImpl(this.config.tokenEndpoint, {
            method: "POST",
            headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
            body: new URLSearchParams(form).toString(),
        });
        const body = (await response.json().catch(() => ({})));
        if (!response.ok) {
            const oauthError = typeof body.error === "string" ? body.error : undefined;
            throw new SignInError(SIGN_IN_ERROR_CODES.tokenRequestFailed, `token endpoint returned ${response.status}${oauthError ? ` (${oauthError})` : ""}`, oauthError, response.status);
        }
        return this.sessionFromTokenResponse(body, previousRefreshToken, previousIdToken);
    }
    sessionFromTokenResponse(body, previousRefreshToken, previousIdToken) {
        if (typeof body.access_token !== "string" ||
            typeof body.token_type !== "string" ||
            typeof body.expires_in !== "number") {
            throw new SignInError(SIGN_IN_ERROR_CODES.invalidTokenResponse, "token response needs access_token, token_type and expires_in");
        }
        const session = {
            accessToken: body.access_token,
            tokenType: body.token_type,
            expiresAtMs: this.now() + body.expires_in * 1000,
            scopes: typeof body.scope === "string" ? body.scope.split(" ").filter(Boolean) : this.scopes(),
        };
        const refreshToken = typeof body.refresh_token === "string" ? body.refresh_token : previousRefreshToken;
        if (refreshToken)
            session.refreshToken = refreshToken;
        const idToken = sessionIdToken(body.id_token, previousIdToken);
        if (idToken)
            session.idToken = idToken;
        return session;
    }
    /**
     * A redirect back to the app that must be completed or refused. One that answers no sign-in started
     * here is ignored while the stored session still works, so a stale or forged link cannot end it.
     */
    isPendingCallback(url) {
        const current = new URL(url);
        const redirect = new URL(this.config.redirectUri);
        if (current.origin !== redirect.origin ||
            current.pathname !== redirect.pathname ||
            (!current.searchParams.has("code") && !current.searchParams.has("error"))) {
            return false;
        }
        if (this.completion !== null)
            return true;
        const callbackState = current.searchParams.get("state");
        if (callbackState !== null && this.answersPending(callbackState))
            return true;
        const session = this.currentSession();
        if (session && (session.refreshToken || session.expiresAtMs > this.now()))
            return false;
        return this.hasAnyPending();
    }
    answersPending(callbackState) {
        if (isPending(readJson(this.storage, this.pendingStateKey(callbackState))))
            return true;
        const legacy = readJson(this.storage, this.storageKey("pending"));
        return isPending(legacy) && legacy.state === callbackState;
    }
    storePending(pending) {
        this.prunePendingSignIns(pending.createdAtMs ?? this.now(), MAX_PENDING_SIGN_INS - 1);
        this.storage.setItem(this.pendingStateKey(pending.state), JSON.stringify(pending));
        this.ownPendingStates.add(pending.state);
        this.indexPendingStates(pending.state);
    }
    takePending(callbackState) {
        if (callbackState) {
            const key = this.pendingStateKey(callbackState);
            const stored = readJson(this.storage, key);
            if (stored !== null) {
                this.storage.removeItem(key);
                this.ownPendingStates.delete(callbackState);
                this.indexPendingStates();
                return isPending(stored) ? stored : null;
            }
        }
        const legacyKey = this.storageKey("pending");
        const legacy = readJson(this.storage, legacyKey);
        if (isPending(legacy) && callbackState === legacy.state) {
            this.storage.removeItem(legacyKey);
            return legacy;
        }
        return null;
    }
    hasAnyPending() {
        if (this.storage.getItem(this.storageKey("pending")) !== null)
            return true;
        for (const state of [...this.ownPendingStates]) {
            if (this.storage.getItem(this.pendingStateKey(state)) !== null)
                return true;
            this.ownPendingStates.delete(state);
        }
        return this.storedPendingKeys().length > 0;
    }
    clearPendingSignIns() {
        this.storage.removeItem(this.storageKey("pending"));
        for (const key of this.allKnownPendingKeys()) {
            this.storage.removeItem(key);
        }
        this.ownPendingStates.clear();
        this.indexPendingStates();
    }
    clearPendingOnMismatch() {
        this.storage.removeItem(this.storageKey("pending"));
        for (const state of this.ownPendingStates) {
            this.storage.removeItem(this.pendingStateKey(state));
        }
        this.ownPendingStates.clear();
        this.indexPendingStates();
        if (isEnumerableStorage(this.storage) && !isSharedLocalStorage(this.storage)) {
            for (const key of this.storedPendingKeys()) {
                this.storage.removeItem(key);
            }
        }
    }
    prunePendingSignIns(nowMs, maxToKeep) {
        const valid = [];
        let order = 0;
        for (const key of this.allKnownPendingKeys()) {
            const stored = readJson(this.storage, key);
            if (!isPending(stored)) {
                this.storage.removeItem(key);
                this.ownPendingStates.delete(this.stateFromPendingKey(key));
                continue;
            }
            if (typeof stored.createdAtMs === "number" && nowMs - stored.createdAtMs > PENDING_TTL_MS) {
                this.storage.removeItem(key);
                this.ownPendingStates.delete(stored.state);
                continue;
            }
            valid.push({ key, state: stored.state, createdAtMs: stored.createdAtMs ?? 0, order: order++ });
        }
        if (valid.length <= maxToKeep)
            return;
        valid.sort((a, b) => a.createdAtMs - b.createdAtMs || a.order - b.order);
        for (const entry of valid.slice(0, valid.length - maxToKeep)) {
            this.storage.removeItem(entry.key);
            this.ownPendingStates.delete(entry.state);
        }
    }
    allKnownPendingKeys() {
        const keys = new Set(this.storedPendingKeys());
        for (const state of this.ownPendingStates) {
            keys.add(this.pendingStateKey(state));
        }
        return [...keys];
    }
    storedPendingKeys() {
        if (!isEnumerableStorage(this.storage)) {
            const index = readJson(this.storage, this.storageKey("pending-index"));
            const states = Array.isArray(index) ? index.filter((state) => typeof state === "string") : [];
            return states.map((state) => this.pendingStateKey(state)).filter((key) => this.storage.getItem(key) !== null);
        }
        const prefix = this.pendingKeyPrefix();
        const keys = [];
        for (let i = 0; i < this.storage.length; i++) {
            const key = this.storage.key(i);
            if (key?.startsWith(prefix))
                keys.push(key);
        }
        return keys;
    }
    /** Lists the stored sign-ins, for a storage that cannot list its own keys. */
    indexPendingStates(added) {
        if (isEnumerableStorage(this.storage))
            return;
        const states = this.storedPendingKeys().map((key) => this.stateFromPendingKey(key));
        if (added !== undefined)
            states.push(added);
        const indexKey = this.storageKey("pending-index");
        if (states.length > 0)
            this.storage.setItem(indexKey, JSON.stringify(states));
        else if (this.storage.getItem(indexKey) !== null)
            this.storage.removeItem(indexKey);
    }
    pendingKeyPrefix() {
        return `${this.storageKey("pending")}:`;
    }
    pendingStateKey(state) {
        return `${this.pendingKeyPrefix()}${state}`;
    }
    stateFromPendingKey(key) {
        return key.slice(this.pendingKeyPrefix().length);
    }
    saveSession(session) {
        this.storage.setItem(this.storageKey("session"), JSON.stringify(session));
        this.setState({ status: SIGN_IN_STATUSES.signedIn, session });
    }
    clearSession() {
        this.storage.removeItem(this.storageKey("session"));
        this.setState({ status: SIGN_IN_STATUSES.signedOut });
    }
    setState(state) {
        this.state = state;
        for (const listener of this.listeners)
            listener();
    }
    scopes() {
        return this.config.scopes ? [...this.config.scopes] : [...DEFAULT_SIGN_IN_SCOPES];
    }
    storageKey(kind) {
        return `${STORAGE_PREFIX}:${this.config.clientId}:${kind}`;
    }
}
function validateEndpoints(config) {
    for (const field of ["issuer", "authorizationEndpoint", "tokenEndpoint", "clientId", "redirectUri"]) {
        if (typeof config[field] !== "string" || config[field] === "") {
            throw new SignInError(SIGN_IN_ERROR_CODES.invalidDiscovery, `sign-in ${field} is required`);
        }
    }
    for (const field of ["authorizationEndpoint", "tokenEndpoint", "redirectUri"]) {
        assertSecureOrLocalHTTP(config[field], field);
    }
    if (config.endSessionEndpoint)
        assertSecureOrLocalHTTP(config.endSessionEndpoint, "endSessionEndpoint");
    if (config.postLogoutRedirectUri)
        assertSecureOrLocalHTTP(config.postLogoutRedirectUri, "postLogoutRedirectUri");
}
function assertSecureOrLocalHTTP(rawUrl, field) {
    const parsed = new URL(rawUrl);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
    if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && local)) {
        throw new SignInError(SIGN_IN_ERROR_CODES.invalidDiscovery, `sign-in ${field} must use https unless it targets localhost`);
    }
}
function randomToken() {
    return base64Url(crypto.getRandomValues(new Uint8Array(RANDOM_BYTES)));
}
function base64Url(bytes) {
    let binary = "";
    for (const byte of bytes)
        binary += String.fromCharCode(byte);
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
/** The page to return to when `url` carries the settings sign-in request, otherwise null. */
function accountSignInReturn(url) {
    const parsed = new URL(url);
    if (parsed.searchParams.get(ACCOUNT_SIGN_IN_PARAM) !== ACCOUNT_SIGN_IN_AGAIN)
        return null;
    parsed.searchParams.delete(ACCOUNT_SIGN_IN_PARAM);
    return `${parsed.pathname}${parsed.search}`;
}
/** `returnTo` as a path on the app's own origin, or "/" when a browser would leave that origin for it. */
function safeReturnTo(returnTo, appUrl) {
    try {
        const { origin } = new URL(appUrl);
        const target = new URL(returnTo, origin);
        const path = `${target.pathname}${target.search}${target.hash}`;
        return target.origin === origin && new URL(path, origin).href === target.href ? path : "/";
    }
    catch {
        return "/";
    }
}
function currentPath() {
    if (typeof window === "undefined")
        return "/";
    const { pathname, search, hash } = window.location;
    return `${pathname}${search}${hash}`;
}
function currentHref() {
    return typeof window === "undefined" ? "http://localhost/" : window.location.href;
}
function readJson(storage, key) {
    const raw = storage.getItem(key);
    if (raw === null)
        return null;
    try {
        return JSON.parse(raw);
    }
    catch {
        storage.removeItem(key);
        return null;
    }
}
function isPending(value) {
    const record = value;
    return (typeof record?.state === "string" && typeof record.codeVerifier === "string" && typeof record.returnTo === "string");
}
function isSession(value) {
    const record = value;
    return (typeof record?.accessToken === "string" &&
        typeof record.tokenType === "string" &&
        typeof record.expiresAtMs === "number" &&
        Array.isArray(record.scopes));
}
function isEnumerableStorage(storage) {
    const candidate = storage;
    return typeof candidate.length === "number" && typeof candidate.key === "function";
}
function isSharedLocalStorage(storage) {
    try {
        return typeof localStorage !== "undefined" && storage === localStorage;
    }
    catch {
        return false;
    }
}
function sameSession(a, b) {
    return (a.accessToken === b.accessToken &&
        a.refreshToken === b.refreshToken &&
        a.idToken === b.idToken &&
        a.expiresAtMs === b.expiresAtMs);
}
function toSignInError(error) {
    if (error instanceof SignInError)
        return error;
    return new SignInError(SIGN_IN_ERROR_CODES.tokenRequestFailed, "sign-in request failed");
}
function isInvalidGrantSignInError(error) {
    return (error instanceof SignInError &&
        error.code === SIGN_IN_ERROR_CODES.tokenRequestFailed &&
        error.oauthError === "invalid_grant" &&
        (error.status === 400 || error.status === 401));
}
function defaultStorage() {
    if (typeof sessionStorage !== "undefined")
        return sessionStorage;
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
/**
 * The ID token kept for sign-out. A refreshed ID token carries no `sid`, and the provider refuses an
 * end-session request whose hint has none, so the sign-in token stays until a new one names a session.
 */
function sessionIdToken(issued, previous) {
    if (typeof issued !== "string")
        return previous;
    if (previous && !idTokenHasSessionId(issued) && idTokenHasSessionId(previous))
        return previous;
    return issued;
}
function idTokenHasSessionId(token) {
    const claims = decodeJwtClaims(token);
    return claims !== null && typeof claims.sid === "string";
}
function sameAccountSession(a, b) {
    if (sameSession(a, b))
        return true;
    const aId = extractSessionIdentity(a);
    const bId = extractSessionIdentity(b);
    if (aId === null && bId === null) {
        return Boolean(a.refreshToken && a.refreshToken === b.refreshToken);
    }
    if (aId === null || bId === null)
        return false;
    return aId.sub === bId.sub && aId.iss === bId.iss && aId.orgId === bId.orgId && aId.sid === bId.sid;
}
function extractSessionIdentity(session) {
    const idClaims = session.idToken ? decodeJwtClaims(session.idToken) : null;
    const accessClaims = decodeJwtClaims(session.accessToken);
    const sub = mergeClaim(claimString(idClaims, "sub"), claimString(accessClaims, "sub"));
    if (!sub.ok || !sub.value)
        return null;
    const iss = mergeClaim(claimString(idClaims, "iss"), claimString(accessClaims, "iss"));
    if (!iss.ok)
        return null;
    const orgId = mergeClaim(claimOrgId(idClaims), claimOrgId(accessClaims));
    if (!orgId.ok)
        return null;
    const sid = mergeClaim(claimString(idClaims, "sid"), claimString(accessClaims, "sid"));
    if (!sid.ok)
        return null;
    return { sub: sub.value, iss: iss.value, orgId: orgId.value, sid: sid.value };
}
function mergeClaim(first, second) {
    if (first !== undefined && second !== undefined && first !== second)
        return { ok: false };
    return { ok: true, value: first ?? second };
}
function claimString(claims, key) {
    if (!claims)
        return undefined;
    const value = claims[key];
    return typeof value === "string" && value !== "" ? value : undefined;
}
function claimOrgId(claims) {
    if (!claims)
        return undefined;
    const top = claimString(claims, "organisation_id") ?? claimString(claims, "org_id");
    if (top !== undefined)
        return top;
    const ext = claims.ext;
    if (typeof ext === "object" && ext !== null && !Array.isArray(ext)) {
        const extRecord = ext;
        return claimString(extRecord, "organisation_id") ?? claimString(extRecord, "org_id");
    }
    return undefined;
}
function decodeJwtClaims(token) {
    const parts = token.split(".");
    if (parts.length !== 3 || !parts[1])
        return null;
    try {
        const claims = JSON.parse(decodeBase64UrlUtf8(parts[1]));
        return typeof claims === "object" && claims !== null && !Array.isArray(claims)
            ? claims
            : null;
    }
    catch {
        return null;
    }
}
function decodeBase64UrlUtf8(segment) {
    const base64 = segment.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}
