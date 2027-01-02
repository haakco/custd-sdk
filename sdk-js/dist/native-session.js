// The signed-in session of a hosted app's native client: its stored tokens, refresh before expiry, one
// refresh at a time, and sign-out. It runs anywhere `fetch` does. How a person signs in differs by runtime:
// `./native-sign-in.ts` (Node) and `./mobile-sign-in.ts` (React Native and Expo) add that.
var __classPrivateFieldGet = (this && this.__classPrivateFieldGet) || function (receiver, state, kind, f) {
    if (kind === "a" && !f) throw new TypeError("Private accessor was defined without a getter");
    if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot read private member from an object whose class did not declare it");
    return kind === "m" ? f : kind === "a" ? f.call(receiver) : f ? f.value : state.get(receiver);
};
var __classPrivateFieldSet = (this && this.__classPrivateFieldSet) || function (receiver, state, value, kind, f) {
    if (kind === "m") throw new TypeError("Private method is not writable");
    if (kind === "a" && !f) throw new TypeError("Private accessor was defined without a setter");
    if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot write private member to an object whose class did not declare it");
    return (kind === "a" ? f.call(receiver, value) : f ? f.value = value : state.set(receiver, value)), value;
};
var _MemoryNativeTokenStore_entries, _NativeSession_instances, _NativeSession_queue, _NativeSession_expiring, _NativeSession_refreshLatest, _NativeSession_refresh, _NativeSession_wasRefreshedElsewhere;
/** Tokens in process memory. Explicit opt-in only, for tests and embeddings that own storage. */
export class MemoryNativeTokenStore {
    constructor() {
        _MemoryNativeTokenStore_entries.set(this, new Map());
    }
    async load(account) {
        return __classPrivateFieldGet(this, _MemoryNativeTokenStore_entries, "f").get(account);
    }
    async save(account, tokens) {
        __classPrivateFieldGet(this, _MemoryNativeTokenStore_entries, "f").set(account, tokens);
    }
    async clear(account) {
        __classPrivateFieldGet(this, _MemoryNativeTokenStore_entries, "f").delete(account);
    }
}
_MemoryNativeTokenStore_entries = new WeakMap();
const DEFAULT_SCOPES = ["openid", "profile", "offline_access"];
const REFRESH_SKEW_MS = 30000;
/** Bounds how long a refresh can hold the stored login's lock. */
const TOKEN_REQUEST_TIMEOUT_MS = 30000;
/** Stored tokens and their refresh. Subclasses add the way a person signs in. */
export class NativeSession {
    constructor(config) {
        _NativeSession_instances.add(this);
        _NativeSession_queue.set(this, Promise.resolve());
        this.native = config.native;
        this.store = config.store;
        // Bound, because a browser's or React Native's fetch refuses another receiver.
        this.fetch = config.fetch ?? ((input, init) => fetch(input, init));
        this.now = config.now ?? Date.now;
        this.scopes = config.scopes ?? [...DEFAULT_SCOPES];
    }
    /** The published native registration this session signs in with. */
    registration() {
        return this.native;
    }
    /** The current access token, refreshed first when it is expired or about to be. */
    async accessToken() {
        const stored = await this.store.load(this.account());
        if (stored && !__classPrivateFieldGet(this, _NativeSession_instances, "m", _NativeSession_expiring).call(this, stored))
            return stored.accessToken;
        const accessToken = stored && (await this.locked(() => __classPrivateFieldGet(this, _NativeSession_instances, "m", _NativeSession_refreshLatest).call(this)));
        if (!accessToken)
            throw new Error("custd: not signed in: call signIn first");
        return accessToken;
    }
    /** Whether a credential is stored. It may still be expired; accessToken refreshes it. */
    async isSignedIn() {
        return (await this.store.load(this.account())) !== undefined;
    }
    /** Signs out: clears the stored credential. */
    async signOut() {
        await this.locked(() => this.store.clear(this.account()));
    }
    /** The stored login's access token, refreshed, or undefined when a person must sign in again. */
    async resume() {
        const stored = await this.store.load(this.account());
        if (!stored?.refreshToken)
            return undefined;
        try {
            return await __classPrivateFieldGet(this, _NativeSession_instances, "m", _NativeSession_refresh).call(this, stored, stored.refreshToken);
        }
        catch (error) {
            if (isInvalidGrantError(error))
                return undefined;
            throw error;
        }
    }
    /** Runs the work with the stored login's lock. Never held while a person is signing in. */
    async locked(work) {
        const release = await (this.store.lockAccount?.(this.account()) ?? this.lock());
        try {
            return await work();
        }
        finally {
            release();
        }
    }
    /** The lock for a store that offers none: one piece of work at a time in this session. */
    lock() {
        let release;
        const held = new Promise((resolve) => {
            release = resolve;
        });
        const turn = __classPrivateFieldGet(this, _NativeSession_queue, "f").then(() => release);
        __classPrivateFieldSet(this, _NativeSession_queue, __classPrivateFieldGet(this, _NativeSession_queue, "f").then(() => held), "f");
        return turn;
    }
    account() {
        return this.native.clientId;
    }
    async storeToken(token) {
        const stored = {
            accessToken: token.access_token,
            refreshToken: token.refresh_token,
            expiresAtMs: this.now() + token.expires_in * 1000,
        };
        await this.store.save(this.account(), stored);
        return stored.accessToken;
    }
    /** The authorization URL of one PKCE sign-in. */
    authorizationUrl(redirectUri, state, codeChallenge) {
        const query = new URLSearchParams({
            response_type: "code",
            client_id: this.native.clientId,
            redirect_uri: redirectUri,
            scope: this.scopes.join(" "),
            state,
            code_challenge: codeChallenge,
            code_challenge_method: "S256",
            audience: this.native.audience,
        });
        return `${this.native.authorizationEndpoint}?${query.toString()}`;
    }
    /** Exchanges a sign-in code for tokens and stores them. */
    async exchangeCode(code, codeVerifier, redirectUri) {
        if (code === "")
            throw new Error("custd: sign-in callback carried no code");
        const token = await this.postForm(this.native.tokenEndpoint, {
            grant_type: "authorization_code",
            code,
            code_verifier: codeVerifier,
            client_id: this.native.clientId,
            redirect_uri: redirectUri,
        });
        return this.locked(() => this.storeToken(token));
    }
    async getJson(url) {
        const response = await this.fetch(url);
        if (!response.ok)
            throw new Error(`custd: HTTP ${response.status} from ${url}`);
        return (await response.json());
    }
    async postForm(endpoint, form) {
        // Hermes, which runs React Native, has no AbortSignal.timeout.
        const deadline = new AbortController();
        const timer = setTimeout(() => deadline.abort(), TOKEN_REQUEST_TIMEOUT_MS);
        const response = await this.fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
            body: new URLSearchParams(form).toString(),
            signal: deadline.signal,
        });
        const text = await response.text().finally(() => clearTimeout(timer));
        if (!response.ok) {
            const error = new Error(`custd: HTTP ${response.status}: ${oauthErrorCodeFromBody(text)}`);
            error.bodyText = text;
            error.status = response.status;
            throw error;
        }
        return JSON.parse(text);
    }
}
_NativeSession_queue = new WeakMap(), _NativeSession_instances = new WeakSet(), _NativeSession_expiring = function _NativeSession_expiring(stored) {
    return this.now() + REFRESH_SKEW_MS >= stored.expiresAtMs;
}, _NativeSession_refreshLatest = async function _NativeSession_refreshLatest() {
    // Another session may have refreshed or signed out while this one waited for the lock.
    const stored = await this.store.load(this.account());
    if (!stored || !__classPrivateFieldGet(this, _NativeSession_instances, "m", _NativeSession_expiring).call(this, stored))
        return stored?.accessToken;
    return stored.refreshToken ? __classPrivateFieldGet(this, _NativeSession_instances, "m", _NativeSession_refresh).call(this, stored, stored.refreshToken) : undefined;
}, _NativeSession_refresh = async function _NativeSession_refresh(stored, refreshToken) {
    // Exchanges the stored login's refresh token, with the lock held. The answer is saved only over
    // that same login: a version of this SDK without the lock may have signed out or signed in
    // meanwhile. Resolves with undefined when that left no usable login.
    let token;
    let refusal;
    try {
        token = await this.postForm(this.native.tokenEndpoint, {
            grant_type: "refresh_token",
            refresh_token: refreshToken,
            client_id: this.native.clientId,
        });
    }
    catch (error) {
        if (!isInvalidGrantError(error))
            throw error;
        refusal = error;
    }
    const latest = await this.store.load(this.account());
    const unchanged = latest?.refreshToken === refreshToken;
    if (token && unchanged) {
        return this.storeToken({ ...token, refresh_token: token.refresh_token ?? refreshToken });
    }
    if (latest && __classPrivateFieldGet(this, _NativeSession_instances, "m", _NativeSession_wasRefreshedElsewhere).call(this, stored, latest))
        return latest.accessToken;
    if (token)
        return undefined;
    if (unchanged)
        await this.store.clear(this.account());
    throw refusal;
}, _NativeSession_wasRefreshedElsewhere = function _NativeSession_wasRefreshedElsewhere(attempted, latest) {
    if (!latest.accessToken)
        return false;
    if (latest.refreshToken && latest.refreshToken !== attempted.refreshToken)
        return true;
    return latest.accessToken !== attempted.accessToken && !__classPrivateFieldGet(this, _NativeSession_instances, "m", _NativeSession_expiring).call(this, latest);
};
export function trimSlash(value) {
    return value.replace(/\/$/, "");
}
function oauthErrorCodeFromBody(text) {
    try {
        const parsed = JSON.parse(text);
        return parsed.error ?? text.trim();
    }
    catch {
        return text.trim();
    }
}
export function oauthErrorCode(error) {
    const body = error?.bodyText;
    return body ? oauthErrorCodeFromBody(body) : "";
}
export function isInvalidGrantError(error) {
    const status = error?.status;
    return (status === 400 || status === 401) && oauthErrorCode(error) === "invalid_grant";
}
