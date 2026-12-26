/** Native sign-in block of the hosted app discovery file `/.well-known/custd.json`. */
export type CustdDiscoveryNativeSignIn = {
    issuer: string;
    authorizationEndpoint: string;
    tokenEndpoint: string;
    endSessionEndpoint?: string;
    deviceEndpoint?: string;
    clientId: string;
    audience: string;
    redirectUris: string[];
    customScheme?: string;
};
/** Tokens for one native client, as stored. The refresh token rotates on every exchange. */
export type NativeStoredTokens = {
    accessToken: string;
    refreshToken?: string;
    expiresAtMs: number;
};
/** Where native sign-in keeps its tokens. The default is the OS credential store. */
export interface NativeTokenStore {
    load(account: string): Promise<NativeStoredTokens | undefined>;
    save(account: string, tokens: NativeStoredTokens): Promise<void>;
    clear(account: string): Promise<void>;
    /**
     * Waits a bounded time for the account's lock and resolves with the function that releases it.
     * {@link NativeSignIn} holds it while it reads the login, exchanges its refresh token and saves
     * the answer. A store that other processes can reach offers it, and the lock must not outlive a
     * process that dies; a store without it is locked inside this process only.
     */
    lockAccount?(account: string): Promise<() => void>;
}
/** Tokens in process memory. Explicit opt-in only, for tests and embeddings that own storage. */
export declare class MemoryNativeTokenStore implements NativeTokenStore {
    #private;
    load(account: string): Promise<NativeStoredTokens | undefined>;
    save(account: string, tokens: NativeStoredTokens): Promise<void>;
    clear(account: string): Promise<void>;
}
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
export type NativeSignInConfig = {
    native: CustdDiscoveryNativeSignIn;
    store?: NativeTokenStore;
    fetch?: typeof fetch;
    now?: () => number;
    scopes?: string[];
    /** Bounds the browser callback wait. Default 3 minutes. */
    signInTimeoutMs?: number;
};
/**
 * A native sign-in session for one hosted app: its published native client plus the store
 * its tokens live in.
 */
export declare class NativeSignIn {
    #private;
    constructor(config: NativeSignInConfig);
    /** Reads the app's discovery document and opens its native sign-in session. */
    static open(appOrigin: string, options?: Omit<NativeSignInConfig, "native">): Promise<NativeSignIn>;
    /** The published native registration this session signs in with. */
    registration(): CustdDiscoveryNativeSignIn;
    /**
     * Ensures a usable session exists and returns the access token. A stored refresh token
     * is exchanged first; only when there is none does the browser flow run — `announce`
     * receives the authorization URL for the caller to open. With no browser available,
     * call {@link NativeSignIn.signInDevice} instead.
     */
    signIn(announce: (authorizationUrl: string) => void): Promise<string>;
    /** Device-code sign-in (RFC 8628) for machines with no browser. */
    signInDevice(announce: (instructions: NativeDeviceInstructions) => void): Promise<string>;
    /** The current access token, refreshed first when it is expired or about to be. */
    accessToken(): Promise<string>;
    /** Whether a credential is stored. It may still be expired; accessToken refreshes it. */
    isSignedIn(): Promise<boolean>;
    /** Signs out: clears the stored credential. */
    signOut(): Promise<void>;
}
