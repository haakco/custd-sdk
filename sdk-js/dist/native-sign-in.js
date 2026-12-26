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
var _MemoryNativeTokenStore_entries, _KeychainNativeTokenStore_instances, _KeychainNativeTokenStore_service, _KeychainNativeTokenStore_entries, _NativeSignIn_instances, _NativeSignIn_native, _NativeSignIn_store, _NativeSignIn_fetch, _NativeSignIn_now, _NativeSignIn_scopes, _NativeSignIn_timeoutMs, _NativeSignIn_refreshing, _NativeSignIn_account, _NativeSignIn_expiring, _NativeSignIn_refresh, _NativeSignIn_probeAccount, _NativeSignIn_wasRefreshedElsewhere, _NativeSignIn_storeToken, _NativeSignIn_probeStore, _NativeSignIn_signInBrowser, _NativeSignIn_getJson, _NativeSignIn_postForm;
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { CredentialEntries } from "./credential-entries.js";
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
/**
 * Tokens in the operating system's credential store (Keychain, Credential Manager, or the
 * Linux secret service) via `@napi-rs/keyring`, one entry per native client id. A
 * credential too large for one entry is split across several.
 */
export class KeychainNativeTokenStore {
    constructor(service = "custd-sdk") {
        _KeychainNativeTokenStore_instances.add(this);
        _KeychainNativeTokenStore_service.set(this, void 0);
        __classPrivateFieldSet(this, _KeychainNativeTokenStore_service, service, "f");
    }
    async load(account) {
        const encoded = (await __classPrivateFieldGet(this, _KeychainNativeTokenStore_instances, "m", _KeychainNativeTokenStore_entries).call(this, account)).load();
        if (encoded === undefined)
            return undefined;
        return JSON.parse(encoded);
    }
    async save(account, tokens) {
        (await __classPrivateFieldGet(this, _KeychainNativeTokenStore_instances, "m", _KeychainNativeTokenStore_entries).call(this, account)).save(JSON.stringify(tokens));
    }
    async clear(account) {
        (await __classPrivateFieldGet(this, _KeychainNativeTokenStore_instances, "m", _KeychainNativeTokenStore_entries).call(this, account)).clear();
    }
}
_KeychainNativeTokenStore_service = new WeakMap(), _KeychainNativeTokenStore_instances = new WeakSet(), _KeychainNativeTokenStore_entries = async function _KeychainNativeTokenStore_entries(account) {
    const { Entry } = await import("@napi-rs/keyring");
    return new CredentialEntries((name) => new Entry(__classPrivateFieldGet(this, _KeychainNativeTokenStore_service, "f"), name), account);
};
const DEFAULT_SCOPES = ["openid", "profile", "offline_access"];
const REFRESH_SKEW_MS = 30000;
/**
 * Larger than a real access token signed with a 4096-bit key, so the probe meets the same size
 * limits as the credential it stands for.
 */
const PROBE_TOKEN_LENGTH = 4096;
/**
 * A native sign-in session for one hosted app: its published native client plus the store
 * its tokens live in.
 */
export class NativeSignIn {
    constructor(config) {
        _NativeSignIn_instances.add(this);
        _NativeSignIn_native.set(this, void 0);
        _NativeSignIn_store.set(this, void 0);
        _NativeSignIn_fetch.set(this, void 0);
        _NativeSignIn_now.set(this, void 0);
        _NativeSignIn_scopes.set(this, void 0);
        _NativeSignIn_timeoutMs.set(this, void 0);
        _NativeSignIn_refreshing.set(this, void 0);
        __classPrivateFieldSet(this, _NativeSignIn_native, config.native, "f");
        __classPrivateFieldSet(this, _NativeSignIn_store, config.store ?? new KeychainNativeTokenStore(), "f");
        __classPrivateFieldSet(this, _NativeSignIn_fetch, config.fetch ?? fetch, "f");
        __classPrivateFieldSet(this, _NativeSignIn_now, config.now ?? Date.now, "f");
        __classPrivateFieldSet(this, _NativeSignIn_scopes, config.scopes ?? [...DEFAULT_SCOPES], "f");
        __classPrivateFieldSet(this, _NativeSignIn_timeoutMs, config.signInTimeoutMs ?? 180000, "f");
    }
    /** Reads the app's discovery document and opens its native sign-in session. */
    static async open(appOrigin, options = {}) {
        const origin = appOrigin.replace(/\/$/, "");
        const response = await (options.fetch ?? fetch)(`${origin}/.well-known/custd.json`);
        if (!response.ok)
            throw new Error(`custd: discovery at ${appOrigin} answered HTTP ${response.status}`);
        const document = (await response.json());
        if (!document.nativeSignIn) {
            throw new Error(`custd: the app at ${appOrigin} has no native sign-in declared`);
        }
        return new NativeSignIn({ ...options, native: document.nativeSignIn });
    }
    /** The published native registration this session signs in with. */
    registration() {
        return __classPrivateFieldGet(this, _NativeSignIn_native, "f");
    }
    /**
     * Ensures a usable session exists and returns the access token. A stored refresh token
     * is exchanged first; only when there is none does the browser flow run — `announce`
     * receives the authorization URL for the caller to open. With no browser available,
     * call {@link NativeSignIn.signInDevice} instead.
     */
    async signIn(announce) {
        await __classPrivateFieldGet(this, _NativeSignIn_instances, "m", _NativeSignIn_probeStore).call(this);
        const stored = await __classPrivateFieldGet(this, _NativeSignIn_store, "f").load(__classPrivateFieldGet(this, _NativeSignIn_instances, "m", _NativeSignIn_account).call(this));
        if (stored?.refreshToken) {
            try {
                return await __classPrivateFieldGet(this, _NativeSignIn_instances, "m", _NativeSignIn_refresh).call(this, stored);
            }
            catch (error) {
                if (!isInvalidGrantError(error))
                    throw error;
            }
        }
        return __classPrivateFieldGet(this, _NativeSignIn_instances, "m", _NativeSignIn_signInBrowser).call(this, announce);
    }
    /** Device-code sign-in (RFC 8628) for machines with no browser. */
    async signInDevice(announce) {
        await __classPrivateFieldGet(this, _NativeSignIn_instances, "m", _NativeSignIn_probeStore).call(this);
        const metadata = await __classPrivateFieldGet(this, _NativeSignIn_instances, "m", _NativeSignIn_getJson).call(this, `${trimSlash(__classPrivateFieldGet(this, _NativeSignIn_native, "f").issuer)}/.well-known/openid-configuration`);
        const endpoint = __classPrivateFieldGet(this, _NativeSignIn_native, "f").deviceEndpoint ?? metadata.device_authorization_endpoint;
        if (!endpoint)
            throw new Error("custd: the issuer does not advertise device authorization");
        const authorization = await __classPrivateFieldGet(this, _NativeSignIn_instances, "m", _NativeSignIn_postForm).call(this, endpoint, {
            client_id: __classPrivateFieldGet(this, _NativeSignIn_native, "f").clientId,
            audience: __classPrivateFieldGet(this, _NativeSignIn_native, "f").audience,
            scope: __classPrivateFieldGet(this, _NativeSignIn_scopes, "f").join(" "),
        });
        announce({
            verificationUri: authorization.verification_uri,
            userCode: authorization.user_code,
            expiresInMs: authorization.expires_in * 1000,
        });
        let intervalMs = Math.max(1000, (authorization.interval ?? 5) * 1000);
        const deadline = __classPrivateFieldGet(this, _NativeSignIn_now, "f").call(this) + authorization.expires_in * 1000;
        for (;;) {
            try {
                const token = await __classPrivateFieldGet(this, _NativeSignIn_instances, "m", _NativeSignIn_postForm).call(this, __classPrivateFieldGet(this, _NativeSignIn_native, "f").tokenEndpoint, {
                    grant_type: "urn:ietf:params:oauth:grant-type:device_code",
                    device_code: authorization.device_code,
                    client_id: __classPrivateFieldGet(this, _NativeSignIn_native, "f").clientId,
                });
                return __classPrivateFieldGet(this, _NativeSignIn_instances, "m", _NativeSignIn_storeToken).call(this, token);
            }
            catch (error) {
                const code = oauthErrorCode(error);
                if (code === "authorization_pending") {
                    // Poll again after the interval.
                }
                else if (code === "slow_down") {
                    intervalMs += 5000;
                }
                else if (code === "access_denied") {
                    throw new Error("custd: device sign-in was declined");
                }
                else if (code === "expired_token") {
                    throw new Error("custd: device sign-in expired; start again with a new code");
                }
                else {
                    throw error;
                }
            }
            if (__classPrivateFieldGet(this, _NativeSignIn_now, "f").call(this) > deadline)
                throw new Error("custd: device sign-in expired; start again with a new code");
            await sleep(intervalMs);
        }
    }
    /** The current access token, refreshed first when it is expired or about to be. */
    async accessToken() {
        const stored = await __classPrivateFieldGet(this, _NativeSignIn_store, "f").load(__classPrivateFieldGet(this, _NativeSignIn_instances, "m", _NativeSignIn_account).call(this));
        if (!stored)
            throw new Error("custd: not signed in: call signIn first");
        if (!__classPrivateFieldGet(this, _NativeSignIn_instances, "m", _NativeSignIn_expiring).call(this, stored))
            return stored.accessToken;
        __classPrivateFieldSet(this, _NativeSignIn_refreshing, __classPrivateFieldGet(this, _NativeSignIn_refreshing, "f") ?? __classPrivateFieldGet(this, _NativeSignIn_instances, "m", _NativeSignIn_refresh).call(this, stored).finally(() => {
            __classPrivateFieldSet(this, _NativeSignIn_refreshing, undefined, "f");
        }), "f");
        return await __classPrivateFieldGet(this, _NativeSignIn_refreshing, "f");
    }
    /** Whether a credential is stored. It may still be expired; accessToken refreshes it. */
    async isSignedIn() {
        return (await __classPrivateFieldGet(this, _NativeSignIn_store, "f").load(__classPrivateFieldGet(this, _NativeSignIn_instances, "m", _NativeSignIn_account).call(this))) !== undefined;
    }
    /** Signs out: clears the stored credential. */
    async signOut() {
        await __classPrivateFieldGet(this, _NativeSignIn_store, "f").clear(__classPrivateFieldGet(this, _NativeSignIn_instances, "m", _NativeSignIn_account).call(this));
    }
}
_NativeSignIn_native = new WeakMap(), _NativeSignIn_store = new WeakMap(), _NativeSignIn_fetch = new WeakMap(), _NativeSignIn_now = new WeakMap(), _NativeSignIn_scopes = new WeakMap(), _NativeSignIn_timeoutMs = new WeakMap(), _NativeSignIn_refreshing = new WeakMap(), _NativeSignIn_instances = new WeakSet(), _NativeSignIn_account = function _NativeSignIn_account() {
    return __classPrivateFieldGet(this, _NativeSignIn_native, "f").clientId;
}, _NativeSignIn_expiring = function _NativeSignIn_expiring(stored) {
    return __classPrivateFieldGet(this, _NativeSignIn_now, "f").call(this) + REFRESH_SKEW_MS >= stored.expiresAtMs;
}, _NativeSignIn_refresh = async function _NativeSignIn_refresh(stored) {
    const refreshToken = stored.refreshToken;
    if (!refreshToken)
        throw new Error("custd: not signed in: call signIn first");
    try {
        const token = await __classPrivateFieldGet(this, _NativeSignIn_instances, "m", _NativeSignIn_postForm).call(this, __classPrivateFieldGet(this, _NativeSignIn_native, "f").tokenEndpoint, {
            grant_type: "refresh_token",
            refresh_token: refreshToken,
            client_id: __classPrivateFieldGet(this, _NativeSignIn_native, "f").clientId,
        });
        token.refresh_token ?? (token.refresh_token = refreshToken);
        return __classPrivateFieldGet(this, _NativeSignIn_instances, "m", _NativeSignIn_storeToken).call(this, token);
    }
    catch (error) {
        if (isInvalidGrantError(error)) {
            const latest = await __classPrivateFieldGet(this, _NativeSignIn_store, "f").load(__classPrivateFieldGet(this, _NativeSignIn_instances, "m", _NativeSignIn_account).call(this));
            if (latest && __classPrivateFieldGet(this, _NativeSignIn_instances, "m", _NativeSignIn_wasRefreshedElsewhere).call(this, stored, latest)) {
                return latest.accessToken;
            }
            if (latest?.refreshToken === refreshToken) {
                await __classPrivateFieldGet(this, _NativeSignIn_store, "f").clear(__classPrivateFieldGet(this, _NativeSignIn_instances, "m", _NativeSignIn_account).call(this));
            }
        }
        throw error;
    }
}, _NativeSignIn_probeAccount = function _NativeSignIn_probeAccount() {
    return `${__classPrivateFieldGet(this, _NativeSignIn_instances, "m", _NativeSignIn_account).call(this)}-probe`;
}, _NativeSignIn_wasRefreshedElsewhere = function _NativeSignIn_wasRefreshedElsewhere(attempted, latest) {
    if (!latest.accessToken)
        return false;
    if (latest.refreshToken && latest.refreshToken !== attempted.refreshToken)
        return true;
    return latest.accessToken !== attempted.accessToken && !__classPrivateFieldGet(this, _NativeSignIn_instances, "m", _NativeSignIn_expiring).call(this, latest);
}, _NativeSignIn_storeToken = async function _NativeSignIn_storeToken(token) {
    const stored = {
        accessToken: token.access_token,
        refreshToken: token.refresh_token,
        expiresAtMs: __classPrivateFieldGet(this, _NativeSignIn_now, "f").call(this) + token.expires_in * 1000,
    };
    await __classPrivateFieldGet(this, _NativeSignIn_store, "f").save(__classPrivateFieldGet(this, _NativeSignIn_instances, "m", _NativeSignIn_account).call(this), stored);
    return stored.accessToken;
}, _NativeSignIn_probeStore = 
/**
 * Fails before any browser opens when there is no usable credential store. Uses a
 * dedicated probe entry so probing never touches or overwrites a concurrent login.
 */
async function _NativeSignIn_probeStore() {
    const probeAccount = __classPrivateFieldGet(this, _NativeSignIn_instances, "m", _NativeSignIn_probeAccount).call(this);
    await __classPrivateFieldGet(this, _NativeSignIn_store, "f").load(probeAccount);
    const probe = { accessToken: `probe${"-".repeat(PROBE_TOKEN_LENGTH)}`, expiresAtMs: 0 };
    await __classPrivateFieldGet(this, _NativeSignIn_store, "f").save(probeAccount, probe);
    await __classPrivateFieldGet(this, _NativeSignIn_store, "f").clear(probeAccount);
}, _NativeSignIn_signInBrowser = async function _NativeSignIn_signInBrowser(announce) {
    let expectedState = "";
    let resolveCallback;
    let rejectCallback;
    const callback = new Promise((resolve, reject) => {
        resolveCallback = resolve;
        rejectCallback = reject;
    });
    const server = createServer((request, response) => {
        const url = new URL(request.url ?? "/", "http://localhost");
        if (url.pathname !== "/callback") {
            response.writeHead(404).end();
            return;
        }
        if (url.searchParams.get("state") !== expectedState) {
            rejectCallback(new Error("custd: sign-in callback state does not match"));
            response.writeHead(400).end("sign-in failed");
            return;
        }
        const problem = url.searchParams.get("error");
        if (problem) {
            rejectCallback(new Error(`custd: sign-in was refused (${problem})`));
            response.writeHead(400).end("sign-in refused");
            return;
        }
        resolveCallback(url.searchParams.get("code") ?? "");
        response.writeHead(200, { "Content-Type": "text/plain" }).end("Signed in. You can close this tab.");
    });
    try {
        await new Promise((resolve, reject) => {
            server.once("error", reject);
            server.listen(0, "127.0.0.1", resolve);
        });
        const { port } = server.address();
        const redirectUri = `http://localhost:${port}/callback`;
        const verifier = randomBase64URL(32);
        const challenge = createHash("sha256").update(verifier).digest("base64url");
        expectedState = randomBase64URL(32);
        const query = new URLSearchParams({
            response_type: "code",
            client_id: __classPrivateFieldGet(this, _NativeSignIn_native, "f").clientId,
            redirect_uri: redirectUri,
            scope: __classPrivateFieldGet(this, _NativeSignIn_scopes, "f").join(" "),
            state: expectedState,
            code_challenge: challenge,
            code_challenge_method: "S256",
            audience: __classPrivateFieldGet(this, _NativeSignIn_native, "f").audience,
        });
        announce(`${__classPrivateFieldGet(this, _NativeSignIn_native, "f").authorizationEndpoint}?${query.toString()}`);
        const code = await Promise.race([
            callback,
            sleep(__classPrivateFieldGet(this, _NativeSignIn_timeoutMs, "f")).then(() => {
                throw new Error("custd: browser sign-in timed out waiting for the callback");
            }),
        ]);
        if (code === "")
            throw new Error("custd: sign-in callback carried no code");
        const token = await __classPrivateFieldGet(this, _NativeSignIn_instances, "m", _NativeSignIn_postForm).call(this, __classPrivateFieldGet(this, _NativeSignIn_native, "f").tokenEndpoint, {
            grant_type: "authorization_code",
            code,
            code_verifier: verifier,
            client_id: __classPrivateFieldGet(this, _NativeSignIn_native, "f").clientId,
            redirect_uri: redirectUri,
        });
        return await __classPrivateFieldGet(this, _NativeSignIn_instances, "m", _NativeSignIn_storeToken).call(this, token);
    }
    finally {
        server.close();
    }
}, _NativeSignIn_getJson = async function _NativeSignIn_getJson(url) {
    const response = await __classPrivateFieldGet(this, _NativeSignIn_fetch, "f").call(this, url);
    if (!response.ok)
        throw new Error(`custd: HTTP ${response.status} from ${url}`);
    return (await response.json());
}, _NativeSignIn_postForm = async function _NativeSignIn_postForm(endpoint, form) {
    const response = await __classPrivateFieldGet(this, _NativeSignIn_fetch, "f").call(this, endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
        body: new URLSearchParams(form).toString(),
    });
    const text = await response.text();
    if (!response.ok) {
        const error = new Error(`custd: HTTP ${response.status}: ${oauthErrorCodeFromBody(text)}`);
        error.bodyText = text;
        error.status = response.status;
        throw error;
    }
    return JSON.parse(text);
};
function trimSlash(value) {
    return value.replace(/\/$/, "");
}
function randomBase64URL(bytes) {
    return randomBytes(bytes).toString("base64url");
}
function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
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
function oauthErrorCode(error) {
    const body = error?.bodyText;
    return body ? oauthErrorCodeFromBody(body) : "";
}
function isInvalidGrantError(error) {
    const status = error?.status;
    return (status === 400 || status === 401) && oauthErrorCode(error) === "invalid_grant";
}
