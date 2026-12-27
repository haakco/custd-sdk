import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import process from "node:process";
import { CredentialEntries, windowsCredentialTarget, withLegacyEntryFallback } from "./credential-entries.js";
import { credentialLockPath, lockCredential } from "./credential-lock.js";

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

/**
 * Tokens in the operating system's credential store (Keychain, Credential Manager, or the
 * Linux secret service) via `@napi-rs/keyring`, one entry per native client id. A
 * credential too large for one entry is split across several.
 */
export class KeychainNativeTokenStore implements NativeTokenStore {
  readonly #service: string;

  constructor(service = "custd-sdk") {
    this.#service = service;
  }

  async #entries(account: string): Promise<CredentialEntries> {
    const { Entry } = await import("@napi-rs/keyring");
    if (process.platform === "win32") {
      return new CredentialEntries(
        (name) =>
          withLegacyEntryFallback(
            Entry.withTarget(windowsCredentialTarget(this.#service, name), this.#service, name),
            new Entry(this.#service, name),
          ),
        account,
      );
    }
    return new CredentialEntries((name) => new Entry(this.#service, name), account);
  }

  async load(account: string): Promise<NativeStoredTokens | undefined> {
    const encoded = (await this.#entries(account)).load();
    return encoded === undefined ? undefined : decodeTokens(encoded);
  }

  async save(account: string, tokens: NativeStoredTokens): Promise<void> {
    (await this.#entries(account)).save(encodeTokens(tokens));
  }

  async clear(account: string): Promise<void> {
    (await this.#entries(account)).clear();
  }

  /** The lock that every Custd SDK on this machine shares for the account. */
  lockAccount(account: string): Promise<() => void> {
    return lockCredential(`${this.#service}\n${account}`, credentialLockPath(this.#service, account));
  }
}

/** The format every Custd SDK shares; expiresAt is in whole Unix seconds. */
function encodeTokens({ accessToken, refreshToken, expiresAtMs }: NativeStoredTokens): string {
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
function decodeTokens(encoded: string): NativeStoredTokens | undefined {
  let stored: Record<string, unknown> | null;
  try {
    stored = JSON.parse(encoded) as Record<string, unknown> | null;
  } catch {
    return undefined;
  }
  const accessToken = stored?.accessToken ?? stored?.access_token;
  const refreshToken = stored?.refreshToken ?? stored?.refresh_token;
  const expiresAtMs = stored?.expiresAtMs;
  const expiresAt =
    stored?.expiresAt ?? stored?.expires_at_unix ?? (typeof expiresAtMs === "number" ? expiresAtMs / 1000 : undefined);
  if (typeof accessToken !== "string" || accessToken === "" || typeof expiresAt !== "number") return undefined;
  return {
    accessToken,
    refreshToken: typeof refreshToken === "string" && refreshToken !== "" ? refreshToken : undefined,
    expiresAtMs: Math.floor(expiresAt) * 1000,
  };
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

const DEFAULT_SCOPES = ["openid", "profile", "offline_access"];
const REFRESH_SKEW_MS = 30_000;
/** Bounds how long a refresh can hold the stored login's lock. */
const TOKEN_REQUEST_TIMEOUT_MS = 30_000;
/**
 * Larger than a real access token signed with a 4096-bit key, so the probe meets the same size
 * limits as the credential it stands for.
 */
const PROBE_TOKEN_LENGTH = 4096;

type TokenResponse = {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
};

/**
 * A native sign-in session for one hosted app: its published native client plus the store
 * its tokens live in.
 */
export class NativeSignIn {
  readonly #native: CustdDiscoveryNativeSignIn;
  readonly #store: NativeTokenStore;
  readonly #fetch: typeof fetch;
  readonly #now: () => number;
  readonly #scopes: string[];
  readonly #timeoutMs: number;

  constructor(config: NativeSignInConfig) {
    this.#native = config.native;
    this.#store = config.store ?? new KeychainNativeTokenStore();
    this.#fetch = config.fetch ?? fetch;
    this.#now = config.now ?? Date.now;
    this.#scopes = config.scopes ?? [...DEFAULT_SCOPES];
    this.#timeoutMs = config.signInTimeoutMs ?? 180_000;
  }

  /** Reads the app's discovery document and opens its native sign-in session. */
  static async open(appOrigin: string, options: Omit<NativeSignInConfig, "native"> = {}): Promise<NativeSignIn> {
    const origin = appOrigin.replace(/\/$/, "");
    const response = await (options.fetch ?? fetch)(`${origin}/.well-known/custd.json`);
    if (!response.ok) throw new Error(`custd: discovery at ${appOrigin} answered HTTP ${response.status}`);
    const document = (await response.json()) as { nativeSignIn?: CustdDiscoveryNativeSignIn };
    if (!document.nativeSignIn) {
      throw new Error(`custd: the app at ${appOrigin} has no native sign-in declared`);
    }
    return new NativeSignIn({ ...options, native: document.nativeSignIn });
  }

  /** The published native registration this session signs in with. */
  registration(): CustdDiscoveryNativeSignIn {
    return this.#native;
  }

  /**
   * Ensures a usable session exists and returns the access token. A stored refresh token
   * is exchanged first; only when there is none does the browser flow run — `announce`
   * receives the authorization URL for the caller to open. With no browser available,
   * call {@link NativeSignIn.signInDevice} instead.
   */
  async signIn(announce: (authorizationUrl: string) => void): Promise<string> {
    const accessToken = await this.#locked(async () => {
      await this.#probeStore();
      const stored = await this.#store.load(this.#account());
      if (!stored?.refreshToken) return undefined;
      try {
        return await this.#refresh(stored, stored.refreshToken);
      } catch (error) {
        if (isInvalidGrantError(error)) return undefined;
        throw error;
      }
    });
    return accessToken ?? this.#signInBrowser(announce);
  }

  /** Device-code sign-in (RFC 8628) for machines with no browser. */
  async signInDevice(announce: (instructions: NativeDeviceInstructions) => void): Promise<string> {
    await this.#locked(() => this.#probeStore());
    const metadata = await this.#getJson<{ device_authorization_endpoint?: string }>(
      `${trimSlash(this.#native.issuer)}/.well-known/openid-configuration`,
    );
    const endpoint = this.#native.deviceEndpoint ?? metadata.device_authorization_endpoint;
    if (!endpoint) throw new Error("custd: the issuer does not advertise device authorization");
    const authorization = await this.#postForm<{
      device_code: string;
      user_code: string;
      verification_uri: string;
      expires_in: number;
      interval?: number;
    }>(endpoint, {
      client_id: this.#native.clientId,
      audience: this.#native.audience,
      scope: this.#scopes.join(" "),
    });
    announce({
      verificationUri: authorization.verification_uri,
      userCode: authorization.user_code,
      expiresInMs: authorization.expires_in * 1000,
    });
    let intervalMs = Math.max(1000, (authorization.interval ?? 5) * 1000);
    const deadline = this.#now() + authorization.expires_in * 1000;
    for (;;) {
      try {
        const token = await this.#postForm<TokenResponse>(this.#native.tokenEndpoint, {
          grant_type: "urn:ietf:params:oauth:grant-type:device_code",
          device_code: authorization.device_code,
          client_id: this.#native.clientId,
        });
        return this.#locked(() => this.#storeToken(token));
      } catch (error) {
        const code = oauthErrorCode(error);
        if (code === "authorization_pending") {
          // Poll again after the interval.
        } else if (code === "slow_down") {
          intervalMs += 5000;
        } else if (code === "access_denied") {
          throw new Error("custd: device sign-in was declined");
        } else if (code === "expired_token") {
          throw new Error("custd: device sign-in expired; start again with a new code");
        } else {
          throw error;
        }
      }
      if (this.#now() > deadline) throw new Error("custd: device sign-in expired; start again with a new code");
      await sleep(intervalMs);
    }
  }

  /** The current access token, refreshed first when it is expired or about to be. */
  async accessToken(): Promise<string> {
    const stored = await this.#store.load(this.#account());
    if (stored && !this.#expiring(stored)) return stored.accessToken;
    const accessToken = stored && (await this.#locked(() => this.#refreshLatest()));
    if (!accessToken) throw new Error("custd: not signed in: call signIn first");
    return accessToken;
  }

  /** Whether a credential is stored. It may still be expired; accessToken refreshes it. */
  async isSignedIn(): Promise<boolean> {
    return (await this.#store.load(this.#account())) !== undefined;
  }

  /** Signs out: clears the stored credential. */
  async signOut(): Promise<void> {
    await this.#locked(() => this.#store.clear(this.#account()));
  }

  async #locked<T>(work: () => Promise<T>): Promise<T> {
    // Runs the work with the stored login's lock. Never held while a person is signing in.
    const account = this.#account();
    const release = await (this.#store.lockAccount?.(account) ?? lockCredential(account));
    try {
      return await work();
    } finally {
      release();
    }
  }

  #account(): string {
    return this.#native.clientId;
  }

  #expiring(stored: NativeStoredTokens): boolean {
    return this.#now() + REFRESH_SKEW_MS >= stored.expiresAtMs;
  }

  async #refreshLatest(): Promise<string | undefined> {
    // Another session may have refreshed or signed out while this one waited for the lock.
    const stored = await this.#store.load(this.#account());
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
      token = await this.#postForm<TokenResponse>(this.#native.tokenEndpoint, {
        grant_type: "refresh_token",
        refresh_token: refreshToken,
        client_id: this.#native.clientId,
      });
    } catch (error) {
      if (!isInvalidGrantError(error)) throw error;
      refusal = error;
    }
    const latest = await this.#store.load(this.#account());
    const unchanged = latest?.refreshToken === refreshToken;
    if (token && unchanged) {
      return this.#storeToken({ ...token, refresh_token: token.refresh_token ?? refreshToken });
    }
    if (latest && this.#wasRefreshedElsewhere(stored, latest)) return latest.accessToken;
    if (token) return undefined;
    if (unchanged) await this.#store.clear(this.#account());
    throw refusal;
  }

  #probeAccount(): string {
    return `${this.#account()}-probe`;
  }

  #wasRefreshedElsewhere(attempted: NativeStoredTokens, latest: NativeStoredTokens): boolean {
    if (!latest.accessToken) return false;
    if (latest.refreshToken && latest.refreshToken !== attempted.refreshToken) return true;
    return latest.accessToken !== attempted.accessToken && !this.#expiring(latest);
  }

  async #storeToken(token: TokenResponse): Promise<string> {
    const stored: NativeStoredTokens = {
      accessToken: token.access_token,
      refreshToken: token.refresh_token,
      expiresAtMs: this.#now() + token.expires_in * 1000,
    };
    await this.#store.save(this.#account(), stored);
    return stored.accessToken;
  }

  /**
   * Fails before any browser opens when there is no usable credential store. Uses a
   * dedicated probe entry so probing never touches or overwrites a concurrent login.
   */
  async #probeStore(): Promise<void> {
    const probeAccount = this.#probeAccount();
    await this.#store.load(probeAccount);
    const probe: NativeStoredTokens = { accessToken: `probe${"-".repeat(PROBE_TOKEN_LENGTH)}`, expiresAtMs: 0 };
    await this.#store.save(probeAccount, probe);
    await this.#store.clear(probeAccount);
  }

  async #signInBrowser(announce: (authorizationUrl: string) => void): Promise<string> {
    let expectedState = "";
    let resolveCallback!: (code: string) => void;
    let rejectCallback!: (error: Error) => void;
    const callback = new Promise<string>((resolve, reject) => {
      resolveCallback = resolve;
      rejectCallback = reject;
    });
    let timer: ReturnType<typeof setTimeout> | undefined;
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
      await new Promise<void>((resolve, reject) => {
        server.once("error", reject);
        server.listen(0, "127.0.0.1", resolve);
      });
      const { port } = server.address() as AddressInfo;
      const redirectUri = `http://localhost:${port}/callback`;
      const verifier = randomBase64URL(32);
      const challenge = createHash("sha256").update(verifier).digest("base64url");
      expectedState = randomBase64URL(32);
      const query = new URLSearchParams({
        response_type: "code",
        client_id: this.#native.clientId,
        redirect_uri: redirectUri,
        scope: this.#scopes.join(" "),
        state: expectedState,
        code_challenge: challenge,
        code_challenge_method: "S256",
        audience: this.#native.audience,
      });
      announce(`${this.#native.authorizationEndpoint}?${query.toString()}`);
      timer = setTimeout(
        () => rejectCallback(new Error("custd: browser sign-in timed out waiting for the callback")),
        this.#timeoutMs,
      );
      const code = await callback;
      if (code === "") throw new Error("custd: sign-in callback carried no code");
      const token = await this.#postForm<TokenResponse>(this.#native.tokenEndpoint, {
        grant_type: "authorization_code",
        code,
        code_verifier: verifier,
        client_id: this.#native.clientId,
        redirect_uri: redirectUri,
      });
      return await this.#locked(() => this.#storeToken(token));
    } finally {
      clearTimeout(timer);
      server.close();
    }
  }

  async #getJson<T>(url: string): Promise<T> {
    const response = await this.#fetch(url);
    if (!response.ok) throw new Error(`custd: HTTP ${response.status} from ${url}`);
    return (await response.json()) as T;
  }

  async #postForm<T>(endpoint: string, form: Record<string, string>): Promise<T> {
    const response = await this.#fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: new URLSearchParams(form).toString(),
      signal: AbortSignal.timeout(TOKEN_REQUEST_TIMEOUT_MS),
    });
    const text = await response.text();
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

function trimSlash(value: string): string {
  return value.replace(/\/$/, "");
}

function randomBase64URL(bytes: number): string {
  return randomBytes(bytes).toString("base64url");
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function oauthErrorCodeFromBody(text: string): string {
  try {
    const parsed = JSON.parse(text) as { error?: string };
    return parsed.error ?? text.trim();
  } catch {
    return text.trim();
  }
}

function oauthErrorCode(error: unknown): string {
  const body = (error as { bodyText?: string } | null)?.bodyText;
  return body ? oauthErrorCodeFromBody(body) : "";
}

function isInvalidGrantError(error: unknown): boolean {
  const status = (error as { status?: number } | null)?.status;
  return (status === 400 || status === 401) && oauthErrorCode(error) === "invalid_grant";
}
