// The signed-in session of a hosted app's native client: its stored tokens, refresh before expiry, one
// refresh at a time, and sign-out. It runs anywhere `fetch` does. How a person signs in differs by runtime:
// `./native-sign-in.ts` (Node) and `./mobile-sign-in.ts` (React Native and Expo) add that.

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
export class MemoryNativeTokenStore implements NativeTokenStore {
  readonly #entries = new Map<string, NativeStoredTokens>();

  async load(account: string): Promise<NativeStoredTokens | undefined> {
    return this.#entries.get(account);
  }

  async save(account: string, tokens: NativeStoredTokens): Promise<void> {
    this.#entries.set(account, tokens);
  }

  async clear(account: string): Promise<void> {
    this.#entries.delete(account);
  }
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

const DEFAULT_SCOPES = ["openid", "profile", "offline_access"];
const REFRESH_SKEW_MS = 30_000;
/** Bounds how long a refresh can hold the stored login's lock. */
const TOKEN_REQUEST_TIMEOUT_MS = 30_000;

/** Stored tokens and their refresh. Subclasses add the way a person signs in. */
export class NativeSession {
  protected readonly native: CustdDiscoveryNativeSignIn;
  protected readonly store: NativeTokenStore;
  protected readonly fetch: typeof fetch;
  protected readonly now: () => number;
  protected readonly scopes: string[];
  #queue: Promise<void> = Promise.resolve();

  constructor(config: NativeSessionConfig) {
    this.native = config.native;
    this.store = config.store;
    // Bound, because a browser's or React Native's fetch refuses another receiver.
    this.fetch = config.fetch ?? ((input, init) => fetch(input, init));
    this.now = config.now ?? Date.now;
    this.scopes = config.scopes ?? [...DEFAULT_SCOPES];
  }

  /** The published native registration this session signs in with. */
  registration(): CustdDiscoveryNativeSignIn {
    return this.native;
  }

  /** The current access token, refreshed first when it is expired or about to be. */
  async accessToken(): Promise<string> {
    const stored = await this.store.load(this.account());
    if (stored && !this.#expiring(stored)) return stored.accessToken;
    const accessToken = stored && (await this.locked(() => this.#refreshLatest()));
    if (!accessToken) throw new Error("custd: not signed in: call signIn first");
    return accessToken;
  }

  /** Whether a credential is stored. It may still be expired; accessToken refreshes it. */
  async isSignedIn(): Promise<boolean> {
    return (await this.store.load(this.account())) !== undefined;
  }

  /** Signs out: clears the stored credential. */
  async signOut(): Promise<void> {
    await this.locked(() => this.store.clear(this.account()));
  }

  /** The stored login's access token, refreshed, or undefined when a person must sign in again. */
  protected async resume(): Promise<string | undefined> {
    const stored = await this.store.load(this.account());
    if (!stored?.refreshToken) return undefined;
    try {
      return await this.#refresh(stored, stored.refreshToken);
    } catch (error) {
      if (isInvalidGrantError(error)) return undefined;
      throw error;
    }
  }

  /** Runs the work with the stored login's lock. Never held while a person is signing in. */
  protected async locked<T>(work: () => Promise<T>): Promise<T> {
    const release = await (this.store.lockAccount?.(this.account()) ?? this.lock());
    try {
      return await work();
    } finally {
      release();
    }
  }

  /** The lock for a store that offers none: one piece of work at a time in this session. */
  protected lock(): Promise<() => void> {
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const turn = this.#queue.then(() => release);
    this.#queue = this.#queue.then(() => held);
    return turn;
  }

  protected account(): string {
    return this.native.clientId;
  }
  #expiring(stored: NativeStoredTokens): boolean {
    return this.now() + REFRESH_SKEW_MS >= stored.expiresAtMs;
  }

  async #refreshLatest(): Promise<string | undefined> {
    // Another session may have refreshed or signed out while this one waited for the lock.
    const stored = await this.store.load(this.account());
    if (!stored || !this.#expiring(stored)) return stored?.accessToken;
    return stored.refreshToken ? this.#refresh(stored, stored.refreshToken) : undefined;
  }

  async #refresh(stored: NativeStoredTokens, refreshToken: string): Promise<string | undefined> {
    // Exchanges the stored login's refresh token, with the lock held. The answer is saved only over
    // that same login: a version of this SDK without the lock may have signed out or signed in
    // meanwhile. Resolves with undefined when that left no usable login.
    let token: TokenResponse | undefined;
    let refusal: unknown;
    try {
      token = await this.postForm<TokenResponse>(this.native.tokenEndpoint, {
        grant_type: "refresh_token",
        refresh_token: refreshToken,
        client_id: this.native.clientId,
      });
    } catch (error) {
      if (!isInvalidGrantError(error)) throw error;
      refusal = error;
    }
    const latest = await this.store.load(this.account());
    const unchanged = latest?.refreshToken === refreshToken;
    if (token && unchanged) {
      return this.storeToken({ ...token, refresh_token: token.refresh_token ?? refreshToken });
    }
    if (latest && this.#wasRefreshedElsewhere(stored, latest)) return latest.accessToken;
    if (token) return undefined;
    if (unchanged) await this.store.clear(this.account());
    throw refusal;
  }

  #wasRefreshedElsewhere(attempted: NativeStoredTokens, latest: NativeStoredTokens): boolean {
    if (!latest.accessToken) return false;
    if (latest.refreshToken && latest.refreshToken !== attempted.refreshToken) return true;
    return latest.accessToken !== attempted.accessToken && !this.#expiring(latest);
  }

  protected async storeToken(token: TokenResponse): Promise<string> {
    const stored: NativeStoredTokens = {
      accessToken: token.access_token,
      refreshToken: token.refresh_token,
      expiresAtMs: this.now() + token.expires_in * 1000,
    };
    await this.store.save(this.account(), stored);
    return stored.accessToken;
  }

  /** The authorization URL of one PKCE sign-in. */
  protected authorizationUrl(redirectUri: string, state: string, codeChallenge: string): string {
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
  protected async exchangeCode(code: string, codeVerifier: string, redirectUri: string): Promise<string> {
    if (code === "") throw new Error("custd: sign-in callback carried no code");
    const token = await this.postForm<TokenResponse>(this.native.tokenEndpoint, {
      grant_type: "authorization_code",
      code,
      code_verifier: codeVerifier,
      client_id: this.native.clientId,
      redirect_uri: redirectUri,
    });
    return this.locked(() => this.storeToken(token));
  }
  protected async getJson<T>(url: string): Promise<T> {
    const response = await this.fetch(url);
    if (!response.ok) throw new Error(`custd: HTTP ${response.status} from ${url}`);
    return (await response.json()) as T;
  }

  protected async postForm<T>(endpoint: string, form: Record<string, string>): Promise<T> {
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
      const error = new Error(`custd: HTTP ${response.status}: ${oauthErrorCodeFromBody(text)}`) as Error & {
        bodyText?: string;
        status?: number;
      };
      error.bodyText = text;
      error.status = response.status;
      throw error;
    }
    return JSON.parse(text) as T;
  }
}

export function trimSlash(value: string): string {
  return value.replace(/\/$/, "");
}

function oauthErrorCodeFromBody(text: string): string {
  try {
    const parsed = JSON.parse(text) as { error?: string };
    return parsed.error ?? text.trim();
  } catch {
    return text.trim();
  }
}

export function oauthErrorCode(error: unknown): string {
  const body = (error as { bodyText?: string } | null)?.bodyText;
  return body ? oauthErrorCodeFromBody(body) : "";
}

export function isInvalidGrantError(error: unknown): boolean {
  const status = (error as { status?: number } | null)?.status;
  return (status === 400 || status === 401) && oauthErrorCode(error) === "invalid_grant";
}
