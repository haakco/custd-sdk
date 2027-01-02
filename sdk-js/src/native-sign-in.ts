import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import process from "node:process";
import { CredentialEntries, windowsCredentialTarget, withLegacyEntryFallback } from "./credential-entries.js";
import { credentialLockPath, lockCredential } from "./credential-lock.js";
import {
  type CustdDiscoveryNativeSignIn,
  NativeSession,
  type NativeSessionConfig,
  type NativeStoredTokens,
  type NativeTokenStore,
  oauthErrorCode,
  type TokenResponse,
  trimSlash,
} from "./native-session.js";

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

export {
  type CustdDiscoveryNativeSignIn,
  MemoryNativeTokenStore,
  type NativeStoredTokens,
  type NativeTokenStore,
} from "./native-session.js";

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

export type NativeSignInConfig = Omit<NativeSessionConfig, "store"> & {
  store?: NativeTokenStore;
  /** Bounds the browser callback wait. Default 3 minutes. */
  signInTimeoutMs?: number;
};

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
  readonly #timeoutMs: number;

  constructor(config: NativeSignInConfig) {
    super({ ...config, store: config.store ?? new KeychainNativeTokenStore() });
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

  /**
   * Ensures a usable session exists and returns the access token. A stored refresh token
   * is exchanged first; only when there is none does the browser flow run — `announce`
   * receives the authorization URL for the caller to open. With no browser available,
   * call {@link NativeSignIn.signInDevice} instead.
   */
  async signIn(announce: (authorizationUrl: string) => void): Promise<string> {
    const accessToken = await this.locked(async () => {
      await this.#probeStore();
      return this.resume();
    });
    return accessToken ?? this.#signInBrowser(announce);
  }

  /** Device-code sign-in (RFC 8628) for machines with no browser. */
  async signInDevice(announce: (instructions: NativeDeviceInstructions) => void): Promise<string> {
    await this.locked(() => this.#probeStore());
    const metadata = await this.getJson<{ device_authorization_endpoint?: string }>(
      `${trimSlash(this.native.issuer)}/.well-known/openid-configuration`,
    );
    const endpoint = this.native.deviceEndpoint ?? metadata.device_authorization_endpoint;
    if (!endpoint) throw new Error("custd: the issuer does not advertise device authorization");
    const authorization = await this.postForm<{
      device_code: string;
      user_code: string;
      verification_uri: string;
      expires_in: number;
      interval?: number;
    }>(endpoint, {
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
        const token = await this.postForm<TokenResponse>(this.native.tokenEndpoint, {
          grant_type: "urn:ietf:params:oauth:grant-type:device_code",
          device_code: authorization.device_code,
          client_id: this.native.clientId,
        });
        return this.locked(() => this.storeToken(token));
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
      if (this.now() > deadline) throw new Error("custd: device sign-in expired; start again with a new code");
      await sleep(intervalMs);
    }
  }

  /** Every Custd SDK on this machine shares one lock per account, whatever store holds the login. */
  protected override lock(): Promise<() => void> {
    return lockCredential(this.account());
  }

  #probeAccount(): string {
    return `${this.account()}-probe`;
  }

  /**
   * Fails before any browser opens when there is no usable credential store. Uses a
   * dedicated probe entry so probing never touches or overwrites a concurrent login.
   */
  async #probeStore(): Promise<void> {
    const probeAccount = this.#probeAccount();
    await this.store.load(probeAccount);
    const probe: NativeStoredTokens = { accessToken: `probe${"-".repeat(PROBE_TOKEN_LENGTH)}`, expiresAtMs: 0 };
    await this.store.save(probeAccount, probe);
    await this.store.clear(probeAccount);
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
      announce(this.authorizationUrl(redirectUri, expectedState, challenge));
      timer = setTimeout(
        () => rejectCallback(new Error("custd: browser sign-in timed out waiting for the callback")),
        this.#timeoutMs,
      );
      const code = await callback;
      return await this.exchangeCode(code, verifier, redirectUri);
    } finally {
      clearTimeout(timer);
      server.close();
    }
  }
}

function randomBase64URL(bytes: number): string {
  return randomBytes(bytes).toString("base64url");
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
