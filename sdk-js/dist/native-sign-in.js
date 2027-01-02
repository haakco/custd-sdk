var __classPrivateFieldSet = (this && this.__classPrivateFieldSet) || function (receiver, state, value, kind, f) {
    if (kind === "m") throw new TypeError("Private method is not writable");
    if (kind === "a" && !f) throw new TypeError("Private accessor was defined without a setter");
    if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot write private member to an object whose class did not declare it");
    return (kind === "a" ? f.call(receiver, value) : f ? f.value = value : state.set(receiver, value)), value;
};
var __classPrivateFieldGet = (this && this.__classPrivateFieldGet) || function (receiver, state, kind, f) {
    if (kind === "a" && !f) throw new TypeError("Private accessor was defined without a getter");
    if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot read private member from an object whose class did not declare it");
    return kind === "m" ? f : kind === "a" ? f.call(receiver) : f ? f.value : state.get(receiver);
};
var _KeychainNativeTokenStore_instances, _KeychainNativeTokenStore_service, _KeychainNativeTokenStore_entries, _NativeSignIn_instances, _NativeSignIn_timeoutMs, _NativeSignIn_probeAccount, _NativeSignIn_probeStore, _NativeSignIn_signInBrowser;
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import process from "node:process";
import { CredentialEntries, windowsCredentialTarget, withLegacyEntryFallback } from "./credential-entries.js";
import { credentialLockPath, lockCredential } from "./credential-lock.js";
import { NativeSession, oauthErrorCode, trimSlash, } from "./native-session.js";
// Native sign-in for a hosted app's desktop and CLI clients, in Node only (import from
// `@haakco/custd-sdk/native`; the browser entry never loads this module).
//
// The app declares native sign-in and Custd publishes the registration in its discovery
// document's `nativeSignIn` block: a second public client (no secret, PKCE, refresh
// rotation, device grant) beside the web client. NativeSignIn owns the whole session:
// stored refresh first, then the browser loopback flow or the device flow, refresh
// before expiry, and sign-out by clearing the stored credential. Tokens live in the
// operating system's credential store by default, never in a plain file and never in
// memory the caller must remember to persist; with no keychain at runtime, sign-in
// refuses before any browser opens instead of keeping a credential insecurely.
export { MemoryNativeTokenStore, } from "./native-session.js";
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
        return encoded === undefined ? undefined : decodeTokens(encoded);
    }
    async save(account, tokens) {
        (await __classPrivateFieldGet(this, _KeychainNativeTokenStore_instances, "m", _KeychainNativeTokenStore_entries).call(this, account)).save(encodeTokens(tokens));
    }
    async clear(account) {
        (await __classPrivateFieldGet(this, _KeychainNativeTokenStore_instances, "m", _KeychainNativeTokenStore_entries).call(this, account)).clear();
    }
    /** The lock that every Custd SDK on this machine shares for the account. */
    lockAccount(account) {
        return lockCredential(`${__classPrivateFieldGet(this, _KeychainNativeTokenStore_service, "f")}\n${account}`, credentialLockPath(__classPrivateFieldGet(this, _KeychainNativeTokenStore_service, "f"), account));
    }
}
_KeychainNativeTokenStore_service = new WeakMap(), _KeychainNativeTokenStore_instances = new WeakSet(), _KeychainNativeTokenStore_entries = async function _KeychainNativeTokenStore_entries(account) {
    const { Entry } = await import("@napi-rs/keyring");
    if (process.platform === "win32") {
        return new CredentialEntries((name) => withLegacyEntryFallback(Entry.withTarget(windowsCredentialTarget(__classPrivateFieldGet(this, _KeychainNativeTokenStore_service, "f"), name), __classPrivateFieldGet(this, _KeychainNativeTokenStore_service, "f"), name), new Entry(__classPrivateFieldGet(this, _KeychainNativeTokenStore_service, "f"), name)), account);
    }
    return new CredentialEntries((name) => new Entry(__classPrivateFieldGet(this, _KeychainNativeTokenStore_service, "f"), name), account);
};
/** The format every Custd SDK shares; expiresAt is in whole Unix seconds. */
function encodeTokens({ accessToken, refreshToken, expiresAtMs }) {
    return JSON.stringify({
        accessToken,
        refreshToken: refreshToken || undefined,
        expiresAt: Math.floor(expiresAtMs / 1000),
    });
}
/**
 * Reads the shared format and what each SDK stored up to v3.203.0: this one kept milliseconds,
 * Python kept fractions of a second and Rust used its own names. A credential that cannot be read
 * counts as signed out: the next sign-in replaces it.
 */
function decodeTokens(encoded) {
    let stored;
    try {
        stored = JSON.parse(encoded);
    }
    catch {
        return undefined;
    }
    const accessToken = stored?.accessToken ?? stored?.access_token;
    const refreshToken = stored?.refreshToken ?? stored?.refresh_token;
    const expiresAtMs = stored?.expiresAtMs;
    const expiresAt = stored?.expiresAt ?? stored?.expires_at_unix ?? (typeof expiresAtMs === "number" ? expiresAtMs / 1000 : undefined);
    if (typeof accessToken !== "string" || accessToken === "" || typeof expiresAt !== "number")
        return undefined;
    return {
        accessToken,
        refreshToken: typeof refreshToken === "string" && refreshToken !== "" ? refreshToken : undefined,
        expiresAtMs: Math.floor(expiresAt) * 1000,
    };
}
/**
 * Larger than a real access token signed with a 4096-bit key, so the probe meets the same size
 * limits as the credential it stands for.
 */
const PROBE_TOKEN_LENGTH = 4096;
/**
 * A native sign-in session for one hosted app: its published native client plus the store
 * its tokens live in.
 */
export class NativeSignIn extends NativeSession {
    constructor(config) {
        super({ ...config, store: config.store ?? new KeychainNativeTokenStore() });
        _NativeSignIn_instances.add(this);
        _NativeSignIn_timeoutMs.set(this, void 0);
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
    /**
     * Ensures a usable session exists and returns the access token. A stored refresh token
     * is exchanged first; only when there is none does the browser flow run — `announce`
     * receives the authorization URL for the caller to open. With no browser available,
     * call {@link NativeSignIn.signInDevice} instead.
     */
    async signIn(announce) {
        const accessToken = await this.locked(async () => {
            await __classPrivateFieldGet(this, _NativeSignIn_instances, "m", _NativeSignIn_probeStore).call(this);
            return this.resume();
        });
        return accessToken ?? __classPrivateFieldGet(this, _NativeSignIn_instances, "m", _NativeSignIn_signInBrowser).call(this, announce);
    }
    /** Device-code sign-in (RFC 8628) for machines with no browser. */
    async signInDevice(announce) {
        await this.locked(() => __classPrivateFieldGet(this, _NativeSignIn_instances, "m", _NativeSignIn_probeStore).call(this));
        const metadata = await this.getJson(`${trimSlash(this.native.issuer)}/.well-known/openid-configuration`);
        const endpoint = this.native.deviceEndpoint ?? metadata.device_authorization_endpoint;
        if (!endpoint)
            throw new Error("custd: the issuer does not advertise device authorization");
        const authorization = await this.postForm(endpoint, {
            client_id: this.native.clientId,
            audience: this.native.audience,
            scope: this.scopes.join(" "),
        });
        announce({
            verificationUri: authorization.verification_uri,
            userCode: authorization.user_code,
            expiresInMs: authorization.expires_in * 1000,
        });
        let intervalMs = Math.max(1000, (authorization.interval ?? 5) * 1000);
        const deadline = this.now() + authorization.expires_in * 1000;
        for (;;) {
            try {
                const token = await this.postForm(this.native.tokenEndpoint, {
                    grant_type: "urn:ietf:params:oauth:grant-type:device_code",
                    device_code: authorization.device_code,
                    client_id: this.native.clientId,
                });
                return this.locked(() => this.storeToken(token));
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
            if (this.now() > deadline)
                throw new Error("custd: device sign-in expired; start again with a new code");
            await sleep(intervalMs);
        }
    }
    /** Every Custd SDK on this machine shares one lock per account, whatever store holds the login. */
    lock() {
        return lockCredential(this.account());
    }
}
_NativeSignIn_timeoutMs = new WeakMap(), _NativeSignIn_instances = new WeakSet(), _NativeSignIn_probeAccount = function _NativeSignIn_probeAccount() {
    return `${this.account()}-probe`;
}, _NativeSignIn_probeStore = 
/**
 * Fails before any browser opens when there is no usable credential store. Uses a
 * dedicated probe entry so probing never touches or overwrites a concurrent login.
 */
async function _NativeSignIn_probeStore() {
    const probeAccount = __classPrivateFieldGet(this, _NativeSignIn_instances, "m", _NativeSignIn_probeAccount).call(this);
    await this.store.load(probeAccount);
    const probe = { accessToken: `probe${"-".repeat(PROBE_TOKEN_LENGTH)}`, expiresAtMs: 0 };
    await this.store.save(probeAccount, probe);
    await this.store.clear(probeAccount);
}, _NativeSignIn_signInBrowser = async function _NativeSignIn_signInBrowser(announce) {
    let expectedState = "";
    let resolveCallback;
    let rejectCallback;
    const callback = new Promise((resolve, reject) => {
        resolveCallback = resolve;
        rejectCallback = reject;
    });
    let timer;
    const server = createServer((request, response) => {
        const url = new URL(request.url ?? "/", "http://localhost");
        if (url.pathname !== "/callback") {
            response.writeHead(404).end();
            return;
        }
        if (url.searchParams.get("state") !== expectedState) {
            // Any page on this machine can call this address, so it must not end the sign-in.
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
        announce(this.authorizationUrl(redirectUri, expectedState, challenge));
        timer = setTimeout(() => rejectCallback(new Error("custd: browser sign-in timed out waiting for the callback")), __classPrivateFieldGet(this, _NativeSignIn_timeoutMs, "f"));
        const code = await callback;
        return await this.exchangeCode(code, verifier, redirectUri);
    }
    finally {
        clearTimeout(timer);
        server.close();
    }
};
function randomBase64URL(bytes) {
    return randomBytes(bytes).toString("base64url");
}
function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}
