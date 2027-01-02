import {
  type CustdDiscoveryNativeSignIn,
  NativeSession,
  type NativeSessionConfig,
  type NativeStoredTokens,
  type NativeTokenStore,
} from "./native-session.js";

// Sign-in for React Native and Expo apps: the system browser, PKCE and the app's own redirect address
// such as `myapp://callback`. The browser, randomness and storage come from the app, so the SDK needs
// no native module of its own. `expo-web-browser`, `expo-crypto` and `expo-secure-store` fit as they are.

/** What the SDK needs of `expo-web-browser`. */
export type AuthBrowser = {
  openAuthSessionAsync(
    url: string,
    redirectUrl: string,
    options?: { preferEphemeralSession?: boolean },
  ): Promise<{ type: string; url?: string }>;
};

/** What the SDK needs of `expo-crypto`. */
export type MobileCrypto = {
  getRandomBytesAsync(byteCount: number): Promise<Uint8Array>;
  digest(algorithm: string, data: Uint8Array): Promise<ArrayBuffer>;
};

/** What the SDK needs of `expo-secure-store`. */
export type SecureItems = {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
};

/** The person closed the sign-in browser. */
export class SignInCancelledError extends Error {
  constructor() {
    super("custd: sign-in was cancelled");
    this.name = "SignInCancelledError";
  }
}

export type AppSignInConfig = NativeSessionConfig & {
  /** One of the redirect addresses the app declares, such as `myapp://callback`. */
  redirectUri: string;
  browser: AuthBrowser;
  crypto: MobileCrypto;
};

/** A hosted app's signed-in session on a phone. */
export class AppSignIn extends NativeSession {
  readonly #redirectUri: string;
  readonly #browser: AuthBrowser;
  readonly #crypto: MobileCrypto;
  #signingIn: Promise<string> | undefined;

  constructor(config: AppSignInConfig) {
    super(config);
    if (!config.native.redirectUris.includes(config.redirectUri)) {
      throw new Error(`custd: ${config.redirectUri} is not a redirect address of this app`);
    }
    this.#redirectUri = config.redirectUri;
    this.#browser = config.browser;
    this.#crypto = config.crypto;
  }

  /** Reads the app's discovery document and opens its session. */
  static async open(appOrigin: string, options: Omit<AppSignInConfig, "native">): Promise<AppSignIn> {
    const response = await (options.fetch ?? fetch)(`${appOrigin.replace(/\/$/, "")}/.well-known/custd.json`);
    if (!response.ok) throw new Error(`custd: discovery at ${appOrigin} answered HTTP ${response.status}`);
    const document = (await response.json()) as { nativeSignIn?: CustdDiscoveryNativeSignIn };
    if (!document.nativeSignIn) throw new Error(`custd: the app at ${appOrigin} has no native sign-in declared`);
    return new AppSignIn({ ...options, native: document.nativeSignIn });
  }

  /**
   * Resolves with an access token: from the stored login when it can be refreshed, otherwise after
   * the person signs in in the system browser. Calls made meanwhile share the one sign-in.
   */
  signIn(): Promise<string> {
    this.#signingIn ??= this.#signIn().finally(() => {
      this.#signingIn = undefined;
    });
    return this.#signingIn;
  }

  async #signIn(): Promise<string> {
    const resumed = await this.locked(() => this.resume());
    if (resumed) return resumed;
    const verifier = await this.#randomText();
    const state = await this.#randomText();
    const challenge = base64Url(new Uint8Array(await this.#crypto.digest("SHA-256", asciiBytes(verifier))));
    // An ephemeral session shares no browser cookie, so after sign-out the next person is asked who they are.
    const answer = await this.#browser.openAuthSessionAsync(
      this.authorizationUrl(this.#redirectUri, state, challenge),
      this.#redirectUri,
      { preferEphemeralSession: true },
    );
    if (answer.type !== "success" || !answer.url) throw new SignInCancelledError();
    return this.exchangeCode(codeFrom(answer.url, state), verifier, this.#redirectUri);
  }

  async #randomText(): Promise<string> {
    return base64Url(await this.#crypto.getRandomBytesAsync(32));
  }
}

function codeFrom(callbackUrl: string, state: string): string {
  const query = callbackUrl.slice(callbackUrl.indexOf("?") + 1).split("#")[0];
  const values = new Map(
    query.split("&").map((pair) => {
      const [name, value = ""] = pair.split("=");
      return [name, decodeURIComponent(value.replace(/\+/g, " "))];
    }),
  );
  if (values.get("state") !== state) throw new Error("custd: the sign-in answer did not match this sign-in");
  const problem = values.get("error");
  if (problem) throw new Error(`custd: sign-in was refused (${problem})`);
  return values.get("code") ?? "";
}

// React Native has no Buffer, and its TextEncoder and btoa differ between engines.
function asciiBytes(text: string): Uint8Array {
  return Uint8Array.from(text, (character) => character.charCodeAt(0));
}

const BASE64_URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

function base64Url(bytes: Uint8Array): string {
  let text = "";
  for (let start = 0; start < bytes.length; start += 3) {
    const chunk = (bytes[start] << 16) | ((bytes[start + 1] ?? 0) << 8) | (bytes[start + 2] ?? 0);
    const characters = Math.min(bytes.length - start, 3) + 1;
    for (let index = 0; index < characters; index++) text += BASE64_URL[(chunk >> (18 - 6 * index)) & 63];
  }
  return text;
}

/** An entry of the secure store holds about 2 KB on some phones; a larger credential is split. */
const PART_LENGTH = 1800;
const SLOTS = ["a", "b"] as const;

type Manifest = { slot: (typeof SLOTS)[number]; parts: number };

/**
 * Keeps tokens in the phone's secure store (`expo-secure-store`). A save writes the parts beside the
 * old ones and then replaces the manifest, so an interrupted save leaves the old login or the new one.
 */
export function secureTokenStore(items: SecureItems, prefix = "custd"): NativeTokenStore {
  const keyOf = (account: string) => `${prefix}.${account.replace(/[^A-Za-z0-9._-]/g, "_")}`;
  const manifestOf = async (key: string): Promise<Manifest | undefined> => {
    const stored = await items.getItemAsync(key);
    return stored ? (JSON.parse(stored) as Manifest) : undefined;
  };
  const remove = async (key: string, manifest: Manifest | undefined) => {
    for (let part = 0; part < (manifest?.parts ?? 0); part++) {
      await items.deleteItemAsync(`${key}.${manifest?.slot}.${part}`);
    }
  };
  return {
    async load(account) {
      const key = keyOf(account);
      const manifest = await manifestOf(key);
      if (!manifest) return undefined;
      let text = "";
      for (let part = 0; part < manifest.parts; part++) {
        const value = await items.getItemAsync(`${key}.${manifest.slot}.${part}`);
        if (value === null) return undefined;
        text += value;
      }
      return JSON.parse(text) as NativeStoredTokens;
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
      await items.setItemAsync(key, JSON.stringify({ slot, parts } satisfies Manifest));
      await remove(key, previous);
    },
    async clear(account) {
      const key = keyOf(account);
      await remove(key, await manifestOf(key));
      await items.deleteItemAsync(key);
    },
  };
}
