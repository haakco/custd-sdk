import { NativeSession, type NativeSessionConfig, type NativeStoredTokens, type NativeTokenStore } from "./native-session.js";
export { type CustdDiscoveryNativeSignIn, MemoryNativeTokenStore, type NativeStoredTokens, type NativeTokenStore, } from "./native-session.js";
/**
 * Tokens in the operating system's credential store (Keychain, Credential Manager, or the
 * Linux secret service) via `@napi-rs/keyring`, one entry per native client id. A
 * credential too large for one entry is split across several.
 */
export declare class KeychainNativeTokenStore implements NativeTokenStore {
    #private;
    constructor(service?: string);
    load(account: string): Promise<NativeStoredTokens | undefined>;
    save(account: string, tokens: NativeStoredTokens): Promise<void>;
    clear(account: string): Promise<void>;
    /** The lock that every Custd SDK on this machine shares for the account. */
    lockAccount(account: string): Promise<() => void>;
}
/** What a device-code sign-in shows the person: where to approve and the code to enter. */
export type NativeDeviceInstructions = {
    verificationUri: string;
    userCode: string;
    expiresInMs: number;
};
export type NativeSignInConfig = Omit<NativeSessionConfig, "store"> & {
    store?: NativeTokenStore;
    /** Bounds the browser callback wait. Default 3 minutes. */
    signInTimeoutMs?: number;
};
/**
 * A native sign-in session for one hosted app: its published native client plus the store
 * its tokens live in.
 */
export declare class NativeSignIn extends NativeSession {
    #private;
    constructor(config: NativeSignInConfig);
    /** Reads the app's discovery document and opens its native sign-in session. */
    static open(appOrigin: string, options?: Omit<NativeSignInConfig, "native">): Promise<NativeSignIn>;
    /**
     * Ensures a usable session exists and returns the access token. A stored refresh token
     * is exchanged first; only when there is none does the browser flow run — `announce`
     * receives the authorization URL for the caller to open. With no browser available,
     * call {@link NativeSignIn.signInDevice} instead.
     */
    signIn(announce: (authorizationUrl: string) => void): Promise<string>;
    /** Device-code sign-in (RFC 8628) for machines with no browser. */
    signInDevice(announce: (instructions: NativeDeviceInstructions) => void): Promise<string>;
    /** Every Custd SDK on this machine shares one lock per account, whatever store holds the login. */
    protected lock(): Promise<() => void>;
}
