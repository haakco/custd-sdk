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
var _AppSignIn_instances, _AppSignIn_redirectUri, _AppSignIn_browser, _AppSignIn_crypto, _AppSignIn_signingIn, _AppSignIn_signIn, _AppSignIn_randomText;
import { NativeSession, } from "./native-session.js";
/** The person closed the sign-in browser. */
export class SignInCancelledError extends Error {
    constructor() {
        super("custd: sign-in was cancelled");
        this.name = "SignInCancelledError";
    }
}
/** A hosted app's signed-in session on a phone. */
export class AppSignIn extends NativeSession {
    constructor(config) {
        super(config);
        _AppSignIn_instances.add(this);
        _AppSignIn_redirectUri.set(this, void 0);
        _AppSignIn_browser.set(this, void 0);
        _AppSignIn_crypto.set(this, void 0);
        _AppSignIn_signingIn.set(this, void 0);
        if (!config.native.redirectUris.includes(config.redirectUri)) {
            throw new Error(`custd: ${config.redirectUri} is not a redirect address of this app`);
        }
        __classPrivateFieldSet(this, _AppSignIn_redirectUri, config.redirectUri, "f");
        __classPrivateFieldSet(this, _AppSignIn_browser, config.browser, "f");
        __classPrivateFieldSet(this, _AppSignIn_crypto, config.crypto, "f");
    }
    /** Reads the app's discovery document and opens its session. */
    static async open(appOrigin, options) {
        const response = await (options.fetch ?? fetch)(`${appOrigin.replace(/\/$/, "")}/.well-known/custd.json`);
        if (!response.ok)
            throw new Error(`custd: discovery at ${appOrigin} answered HTTP ${response.status}`);
        const document = (await response.json());
        if (!document.nativeSignIn)
            throw new Error(`custd: the app at ${appOrigin} has no native sign-in declared`);
        return new AppSignIn({ ...options, native: document.nativeSignIn });
    }
    /**
     * Resolves with an access token: from the stored login when it can be refreshed, otherwise after
     * the person signs in in the system browser. Calls made meanwhile share the one sign-in.
     */
    signIn() {
        __classPrivateFieldSet(this, _AppSignIn_signingIn, __classPrivateFieldGet(this, _AppSignIn_signingIn, "f") ?? __classPrivateFieldGet(this, _AppSignIn_instances, "m", _AppSignIn_signIn).call(this).finally(() => {
            __classPrivateFieldSet(this, _AppSignIn_signingIn, undefined, "f");
        }), "f");
        return __classPrivateFieldGet(this, _AppSignIn_signingIn, "f");
    }
}
_AppSignIn_redirectUri = new WeakMap(), _AppSignIn_browser = new WeakMap(), _AppSignIn_crypto = new WeakMap(), _AppSignIn_signingIn = new WeakMap(), _AppSignIn_instances = new WeakSet(), _AppSignIn_signIn = async function _AppSignIn_signIn() {
    const resumed = await this.locked(() => this.resume());
    if (resumed)
        return resumed;
    const verifier = await __classPrivateFieldGet(this, _AppSignIn_instances, "m", _AppSignIn_randomText).call(this);
    const state = await __classPrivateFieldGet(this, _AppSignIn_instances, "m", _AppSignIn_randomText).call(this);
    const challenge = base64Url(new Uint8Array(await __classPrivateFieldGet(this, _AppSignIn_crypto, "f").digest("SHA-256", asciiBytes(verifier))));
    // An ephemeral session shares no browser cookie, so after sign-out the next person is asked who they are.
    const answer = await __classPrivateFieldGet(this, _AppSignIn_browser, "f").openAuthSessionAsync(this.authorizationUrl(__classPrivateFieldGet(this, _AppSignIn_redirectUri, "f"), state, challenge), __classPrivateFieldGet(this, _AppSignIn_redirectUri, "f"), { preferEphemeralSession: true });
    if (answer.type !== "success" || !answer.url)
        throw new SignInCancelledError();
    return this.exchangeCode(codeFrom(answer.url, state), verifier, __classPrivateFieldGet(this, _AppSignIn_redirectUri, "f"));
}, _AppSignIn_randomText = async function _AppSignIn_randomText() {
    return base64Url(await __classPrivateFieldGet(this, _AppSignIn_crypto, "f").getRandomBytesAsync(32));
};
function codeFrom(callbackUrl, state) {
    const query = callbackUrl.slice(callbackUrl.indexOf("?") + 1).split("#")[0];
    const values = new Map(query.split("&").map((pair) => {
        const [name, value = ""] = pair.split("=");
        return [name, decodeURIComponent(value.replace(/\+/g, " "))];
    }));
    if (values.get("state") !== state)
        throw new Error("custd: the sign-in answer did not match this sign-in");
    const problem = values.get("error");
    if (problem)
        throw new Error(`custd: sign-in was refused (${problem})`);
    return values.get("code") ?? "";
}
// React Native has no Buffer, and its TextEncoder and btoa differ between engines.
function asciiBytes(text) {
    return Uint8Array.from(text, (character) => character.charCodeAt(0));
}
const BASE64_URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
function base64Url(bytes) {
    let text = "";
    for (let start = 0; start < bytes.length; start += 3) {
        const chunk = (bytes[start] << 16) | ((bytes[start + 1] ?? 0) << 8) | (bytes[start + 2] ?? 0);
        const characters = Math.min(bytes.length - start, 3) + 1;
        for (let index = 0; index < characters; index++)
            text += BASE64_URL[(chunk >> (18 - 6 * index)) & 63];
    }
    return text;
}
/** An entry of the secure store holds about 2 KB on some phones; a larger credential is split. */
const PART_LENGTH = 1800;
const SLOTS = ["a", "b"];
/**
 * Keeps tokens in the phone's secure store (`expo-secure-store`). A save writes the parts beside the
 * old ones and then replaces the manifest, so an interrupted save leaves the old login or the new one.
 */
export function secureTokenStore(items, prefix = "custd") {
    const keyOf = (account) => `${prefix}.${account.replace(/[^A-Za-z0-9._-]/g, "_")}`;
    const manifestOf = async (key) => {
        const stored = await items.getItemAsync(key);
        return stored ? JSON.parse(stored) : undefined;
    };
    const remove = async (key, manifest) => {
        for (let part = 0; part < (manifest?.parts ?? 0); part++) {
            await items.deleteItemAsync(`${key}.${manifest?.slot}.${part}`);
        }
    };
    return {
        async load(account) {
            const key = keyOf(account);
            const manifest = await manifestOf(key);
            if (!manifest)
                return undefined;
            let text = "";
            for (let part = 0; part < manifest.parts; part++) {
                const value = await items.getItemAsync(`${key}.${manifest.slot}.${part}`);
                if (value === null)
                    return undefined;
                text += value;
            }
            return JSON.parse(text);
        },
        async save(account, tokens) {
            const key = keyOf(account);
            const previous = await manifestOf(key);
            const slot = previous?.slot === SLOTS[0] ? SLOTS[1] : SLOTS[0];
            const text = JSON.stringify(tokens);
            const parts = Math.ceil(text.length / PART_LENGTH);
            for (let part = 0; part < parts; part++) {
                await items.setItemAsync(`${key}.${slot}.${part}`, text.slice(part * PART_LENGTH, (part + 1) * PART_LENGTH));
            }
            await items.setItemAsync(key, JSON.stringify({ slot, parts }));
            await remove(key, previous);
        },
        async clear(account) {
            const key = keyOf(account);
            await remove(key, await manifestOf(key));
            await items.deleteItemAsync(key);
        },
    };
}
