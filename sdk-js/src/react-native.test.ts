import { createHash, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  AppEventTracker,
  AppSignIn,
  type AppSignInConfig,
  SignInCancelledError,
  secureTokenStore,
} from "./react-native.js";

const native = {
  issuer: "https://auth.example.test",
  authorizationEndpoint: "https://auth.example.test/oauth2/auth",
  tokenEndpoint: "https://auth.example.test/oauth2/token",
  clientId: "11111111-2222-3333-4444-555555555555",
  audience: "starter-native-api",
  redirectUris: ["example://callback"],
};

const crypto = {
  getRandomBytesAsync: async (count: number) => new Uint8Array(randomBytes(count)),
  digest: async (_algorithm: string, data: Uint8Array) =>
    new Uint8Array(createHash("sha256").update(data).digest()).buffer,
};

function memoryKeychain(limit = 2048) {
  const values = new Map<string, string>();
  return {
    values,
    getItemAsync: async (key: string) => values.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => {
      if (!/^[A-Za-z0-9._-]+$/.test(key)) throw new Error(`invalid key ${key}`);
      if (value.length > limit) throw new Error("value too large");
      values.set(key, value);
    },
    deleteItemAsync: async (key: string) => {
      values.delete(key);
    },
  };
}

type Exchange = Record<string, string>;

function issuer(accessTokens: string[], expiresIn = 3600) {
  const exchanges: Exchange[] = [];
  const fetch = async (_url: unknown, init?: RequestInit) => {
    exchanges.push(Object.fromEntries(new URLSearchParams(String(init?.body))));
    const token = accessTokens.shift() ?? "spent";
    return new Response(
      JSON.stringify({ access_token: token, refresh_token: `refresh-${exchanges.length}`, expires_in: expiresIn }),
    );
  };
  return { exchanges, fetch: fetch as typeof globalThis.fetch };
}

function browserThatReturns(answer: (authorization: URL) => { type: string; url?: string }) {
  const opened: URL[] = [];
  return {
    opened,
    openAuthSessionAsync: async (url: string) => {
      opened.push(new URL(url));
      return answer(new URL(url));
    },
  };
}

const approve = (authorization: URL) => ({
  type: "success",
  url: `example://callback?code=the%20code&state=${authorization.searchParams.get("state")}`,
});

function signInWith(overrides: Partial<AppSignInConfig>): AppSignIn {
  return new AppSignIn({
    native,
    redirectUri: "example://callback",
    crypto,
    browser: browserThatReturns(approve),
    store: secureTokenStore(memoryKeychain()),
    ...overrides,
  });
}

describe("AppSignIn", () => {
  it("signs in through the system browser with PKCE and keeps the tokens", async () => {
    const server = issuer(["access-1"]);
    const browser = browserThatReturns(approve);
    const session = signInWith({ browser, fetch: server.fetch });

    await expect(session.signIn()).resolves.toBe("access-1");

    const [authorization] = browser.opened;
    const [exchange] = server.exchanges;
    expect(authorization.searchParams.get("client_id")).toBe(native.clientId);
    expect(authorization.searchParams.get("redirect_uri")).toBe("example://callback");
    expect(authorization.searchParams.get("scope")).toBe("openid profile offline_access");
    expect(authorization.searchParams.get("code_challenge")).toBe(
      createHash("sha256").update(exchange.code_verifier).digest("base64url"),
    );
    expect(exchange).toMatchObject({ grant_type: "authorization_code", code: "the code" });
    await expect(session.accessToken()).resolves.toBe("access-1");
  });

  it("refuses an answer for another sign-in, and a cancelled one", async () => {
    const forged = browserThatReturns(() => ({ type: "success", url: "example://callback?code=x&state=other" }));
    await expect(signInWith({ browser: forged }).signIn()).rejects.toThrow("did not match");
    const closed = browserThatReturns(() => ({ type: "cancel" }));
    await expect(signInWith({ browser: closed }).signIn()).rejects.toBeInstanceOf(SignInCancelledError);
  });

  it("refuses a redirect address the app did not declare", () => {
    expect(() => signInWith({ redirectUri: "other://callback" })).toThrow("not a redirect address");
  });

  it("refreshes once however many calls ask, and signs out", async () => {
    let now = 1_000_000;
    const server = issuer(["access-1", "access-2"], 60);
    const session = signInWith({ fetch: server.fetch, now: () => now });
    await session.signIn();
    now += 120_000;

    await expect(Promise.all([session.accessToken(), session.accessToken()])).resolves.toEqual([
      "access-2",
      "access-2",
    ]);
    expect(server.exchanges.map((exchange) => exchange.grant_type)).toEqual(["authorization_code", "refresh_token"]);

    await session.signOut();
    await expect(session.isSignedIn()).resolves.toBe(false);
    await expect(session.accessToken()).rejects.toThrow("not signed in");
  });

  it("splits a large credential across entries the secure store accepts", async () => {
    const keychain = memoryKeychain();
    const store = secureTokenStore(keychain);
    const tokens = { accessToken: "a".repeat(5000), refreshToken: "r", expiresAtMs: 5000 };

    await store.save("client/one", tokens);
    await expect(store.load("client/one")).resolves.toEqual(tokens);
    await store.save("client/one", { ...tokens, accessToken: "short" });
    await expect(store.load("client/one")).resolves.toMatchObject({ accessToken: "short" });
    await store.clear("client/one");
    expect(keychain.values.size).toBe(0);
  });
});

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: async (key: string) => {
      values.delete(key);
    },
  };
}

describe("AppEventTracker", () => {
  const config = {
    baseUrl: "https://api.example.test/",
    mobileKey: "site_mk_dddddddddddddddddddddddddddddddd",
    platform: "ios" as const,
    appVersion: "1.2.3",
    locale: "en-ZA",
    timezone: "Africa/Johannesburg",
  };

  it("sends screens and events with the mobile key, and keeps them when the send fails", async () => {
    const storage = memoryStorage();
    const sent: { url: string; headers: unknown; events: Record<string, unknown>[] }[] = [];
    let online = false;
    const fetch = (async (url: unknown, init?: RequestInit) => {
      if (!online) throw new TypeError("offline");
      const { events } = JSON.parse(String(init?.body));
      sent.push({ url: String(url), headers: init?.headers, events });
      return new Response(JSON.stringify({ results: events.map(() => ({ success: true, status: 202 })) }), {
        status: 202,
      });
    }) as typeof globalThis.fetch;
    const tracker = new AppEventTracker({ ...config, storage, fetch });

    await tracker.screen("items");
    await tracker.track("custom-event", { name: "item-added" });
    await expect(tracker.flush()).rejects.toThrow("offline");
    online = true;
    await new AppEventTracker({ ...config, storage, fetch }).flush();

    expect(sent).toHaveLength(1);
    expect(sent[0].url).toBe("https://api.example.test/api/v1/collect/events/batch");
    expect(sent[0].headers).toMatchObject({ "X-Custd-Mobile-Key": config.mobileKey });
    expect(sent[0].events.map((event) => [event.eventTypeSlug, event.payload])).toEqual([
      ["page-view", { path: "/items", title: "items" }],
      ["custom-event", { name: "item-added" }],
    ]);
    expect(sent[0].events[0].anonymousId).toBe(sent[0].events[1].anonymousId);
  });

  it("refuses a key that is not a mobile key", () => {
    expect(() => new AppEventTracker({ ...config, mobileKey: "site_pk_x", storage: memoryStorage() })).toThrow(
      "site_mk_",
    );
  });
});
