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
export type NativeSessionConfig = {
    native: CustdDiscoveryNativeSignIn;
    store: NativeTokenStore;
    fetch?: typeof fetch;
    now?: () => number;
    scopes?: string[];
};
export type TokenResponse = {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
};
/** Stored tokens and their refresh. Subclasses add the way a person signs in. */
export declare class NativeSession {
    #private;
    protected readonly native: CustdDiscoveryNativeSignIn;
    protected readonly store: NativeTokenStore;
    protected readonly fetch: typeof fetch;
    protected readonly now: () => number;
    protected readonly scopes: string[];
    constructor(config: NativeSessionConfig);
    /** The published native registration this session signs in with. */
    registration(): CustdDiscoveryNativeSignIn;
    /** The current access token, refreshed first when it is expired or about to be. */
    accessToken(): Promise<string>;
    /** Whether a credential is stored. It may still be expired; accessToken refreshes it. */
    isSignedIn(): Promise<boolean>;
    /** Signs out: clears the stored credential. */
    signOut(): Promise<void>;
    /** The stored login's access token, refreshed, or undefined when a person must sign in again. */
    protected resume(): Promise<string | undefined>;
    /** Runs the work with the stored login's lock. Never held while a person is signing in. */
    protected locked<T>(work: () => Promise<T>): Promise<T>;
    /** The lock for a store that offers none: one piece of work at a time in this session. */
    protected lock(): Promise<() => void>;
    protected account(): string;
    protected storeToken(token: TokenResponse): Promise<string>;
    /** The authorization URL of one PKCE sign-in. */
    protected authorizationUrl(redirectUri: string, state: string, codeChallenge: string): string;
    /** Exchanges a sign-in code for tokens and stores them. */
    protected exchangeCode(code: string, codeVerifier: string, redirectUri: string): Promise<string>;
    protected getJson<T>(url: string): Promise<T>;
    protected postForm<T>(endpoint: string, form: Record<string, string>): Promise<T>;
}
export declare function trimSlash(value: string): string;
export declare function oauthErrorCode(error: unknown): string;
export declare function isInvalidGrantError(error: unknown): boolean;
