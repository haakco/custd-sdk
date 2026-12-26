import { describe, expect, it, vi } from "vitest";
import {
  type CustdDiscoveryNativeSignIn,
  MemoryNativeTokenStore,
  NativeSignIn,
  type NativeStoredTokens,
} from "./native-sign-in.js";

const CLIENT_ID = "custd-app-env-app-native";
const ISSUER = "https://auth.custd.test";

function native(): CustdDiscoveryNativeSignIn {
  return {
    issuer: ISSUER,
    authorizationEndpoint: `${ISSUER}/oauth2/auth`,
    tokenEndpoint: `${ISSUER}/oauth2/token`,
    deviceEndpoint: `${ISSUER}/oauth2/device/auth`,
    clientId: CLIENT_ID,
    audience: "app-native",
    redirectUris: ["http://localhost/callback", "donewhen://callback"],
    customScheme: "donewhen",
  };
}

function tokenResponse(access: string, refresh = "rt-new"): Response {
  return new Response(
    JSON.stringify({ access_token: access, refresh_token: refresh, token_type: "bearer", expires_in: 3600 }),
    {
      status: 200,
      headers: { "Content-Type": "application/json" },
    },
  );
}

describe("NativeSignIn", () => {
  it("refreshes the stored credential without opening a browser", async () => {
    const store = new MemoryNativeTokenStore();
    await store.save(CLIENT_ID, { accessToken: "stale", refreshToken: "rt-old", expiresAtMs: 0 });
    const fetchFn = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      void init;
      expect(String(url)).toBe(`${ISSUER}/oauth2/token`);
      return tokenResponse("at-refreshed");
    });
    const session = new NativeSignIn({ native: native(), store, fetch: fetchFn as typeof fetch });
    const access = await session.signIn(() => {
      throw new Error("browser must not open when a refresh works");
    });
    expect(access).toBe("at-refreshed");
    expect((await store.load(CLIENT_ID))?.refreshToken).toBe("rt-new");
  });

  it("runs the loopback browser flow and stores the token", async () => {
    const store = new MemoryNativeTokenStore();
    const fetchFn = vi.fn(async () => tokenResponse("at-browser"));
    const session = new NativeSignIn({ native: native(), store, fetch: fetchFn as typeof fetch });
    const announce = (authorizationUrl: string) => {
      const parsed = new URL(authorizationUrl);
      expect(parsed.searchParams.get("code_challenge")).toBeTruthy();
      expect(parsed.searchParams.get("code_challenge_method")).toBe("S256");
      const redirect = parsed.searchParams.get("redirect_uri") ?? "";
      void fetch(`${redirect}?code=code-1&state=${parsed.searchParams.get("state")}`);
    };
    await expect(session.signIn(announce)).resolves.toBe("at-browser");
    await expect(session.isSignedIn()).resolves.toBe(true);
  });

  it("runs the device flow and stores the token", async () => {
    const store = new MemoryNativeTokenStore();
    const fetchFn = vi.fn(async (url: string | URL | Request) => {
      const target = String(url);
      if (target.endsWith("/.well-known/openid-configuration")) {
        return new Response(JSON.stringify({ device_authorization_endpoint: `${ISSUER}/oauth2/device/auth` }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (target === `${ISSUER}/oauth2/device/auth`) {
        return new Response(
          JSON.stringify({
            device_code: "dc-1",
            user_code: "ABCD1234",
            verification_uri: `${ISSUER}/device`,
            expires_in: 600,
            interval: 0,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return tokenResponse("at-device");
    });
    const session = new NativeSignIn({ native: native(), store, fetch: fetchFn as typeof fetch });
    let shown = "";
    const access = await session.signInDevice((instructions) => {
      shown = instructions.userCode;
    });
    expect(shown).toBe("ABCD1234");
    expect(access).toBe("at-device");
  });

  it("serves fresh tokens, refreshes expiring ones, and clears on sign-out", async () => {
    const store = new MemoryNativeTokenStore();
    const now = Date.now();
    const fresh: NativeStoredTokens = { accessToken: "fresh", refreshToken: "rt-1", expiresAtMs: now + 3_600_000 };
    await store.save(CLIENT_ID, fresh);
    const fetchFn = vi.fn(async () => tokenResponse("at-2", "rt-2"));
    const session = new NativeSignIn({ native: native(), store, fetch: fetchFn as typeof fetch, now: () => now });
    await expect(session.accessToken()).resolves.toBe("fresh");
    await store.save(CLIENT_ID, { ...fresh, accessToken: "expiring", expiresAtMs: now + 10_000 });
    await expect(session.accessToken()).resolves.toBe("at-2");
    await session.signOut();
    await expect(session.accessToken()).rejects.toThrow(/not signed in/);
  });

  it("refuses a broken credential store before any browser opens", async () => {
    const broken: NativeStoredTokens = { accessToken: "x", expiresAtMs: 0 };
    void broken;
    const store = {
      load: async () => {
        throw new Error("keychain unavailable");
      },
      save: async () => {
        throw new Error("keychain unavailable");
      },
      clear: async () => undefined,
    };
    const session = new NativeSignIn({ native: native(), store });
    await expect(session.signIn(() => undefined)).rejects.toThrow(/keychain unavailable/);
  });

  it("preserves stored tokens on transient network errors and 503 during refresh", async () => {
    const store = new MemoryNativeTokenStore();
    const now = 1_000_000;
    const initial: NativeStoredTokens = { accessToken: "expiring", refreshToken: "rt-1", expiresAtMs: now - 1000 };
    await store.save(CLIENT_ID, initial);

    const networkErrorFetch = vi.fn(async () => {
      throw new TypeError("network down");
    });
    const sessionNetwork = new NativeSignIn({
      native: native(),
      store,
      fetch: networkErrorFetch as typeof fetch,
      now: () => now,
    });
    await expect(sessionNetwork.accessToken()).rejects.toThrow(/network down/);
    expect(await store.load(CLIENT_ID)).toEqual(initial);

    const unavailableFetch = vi.fn(
      async () => new Response(JSON.stringify({ error: "temporarily_unavailable" }), { status: 503 }),
    );
    const session503 = new NativeSignIn({
      native: native(),
      store,
      fetch: unavailableFetch as typeof fetch,
      now: () => now,
    });
    await expect(session503.accessToken()).rejects.toThrow(/503/);
    expect(await store.load(CLIENT_ID)).toEqual(initial);
    await expect(
      session503.signIn(() => {
        throw new Error("browser must not open on transient 503");
      }),
    ).rejects.toThrow(/503/);
    expect(await store.load(CLIENT_ID)).toEqual(initial);
  });

  it("clears stored tokens on invalid_grant when the stored refresh token still matches", async () => {
    const store = new MemoryNativeTokenStore();
    const now = 1_000_000;
    await store.save(CLIENT_ID, { accessToken: "expiring", refreshToken: "rt-revoked", expiresAtMs: now - 1000 });

    const fetchFn = vi.fn(
      async () =>
        new Response(JSON.stringify({ error: "invalid_grant" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        }),
    );
    const session = new NativeSignIn({ native: native(), store, fetch: fetchFn as typeof fetch, now: () => now });
    await expect(session.accessToken()).rejects.toThrow(/invalid_grant/);
    expect(await store.load(CLIENT_ID)).toBeUndefined();
  });

  it("keeps and returns the newer stored token on invalid_grant when another process already rotated it", async () => {
    const store = new MemoryNativeTokenStore();
    const now = 1_000_000;
    await store.save(CLIENT_ID, { accessToken: "old-at", refreshToken: "rt-1", expiresAtMs: now - 1000 });
    const rotated: NativeStoredTokens = {
      accessToken: "fresh-at-from-peer",
      refreshToken: "rt-2",
      expiresAtMs: now + 3_600_000,
    };

    const fetchFn = vi.fn(async () => {
      await store.save(CLIENT_ID, rotated);
      return new Response(JSON.stringify({ error: "invalid_grant" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    });
    const session = new NativeSignIn({ native: native(), store, fetch: fetchFn as typeof fetch, now: () => now });

    await expect(session.accessToken()).resolves.toBe("fresh-at-from-peer");
    expect(await store.load(CLIENT_ID)).toEqual(rotated);
  });

  it("clears a revoked unexpired credential and opens the browser on invalid_grant during signIn", async () => {
    const store = new MemoryNativeTokenStore();
    const now = 1_000_000;
    await store.save(CLIENT_ID, {
      accessToken: "at-revoked-unexpired",
      refreshToken: "rt-revoked",
      expiresAtMs: now + 3_600_000,
    });
    const fetchFn = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const params = new URLSearchParams(String(init?.body ?? ""));
      if (params.get("grant_type") === "refresh_token") {
        return new Response(JSON.stringify({ error: "invalid_grant" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }
      return tokenResponse("at-browser-fresh", "rt-browser-fresh");
    });
    const session = new NativeSignIn({ native: native(), store, fetch: fetchFn as typeof fetch, now: () => now });
    let browserOpened = false;
    const access = await session.signIn((authorizationUrl) => {
      browserOpened = true;
      const parsed = new URL(authorizationUrl);
      const redirect = parsed.searchParams.get("redirect_uri") ?? "";
      void fetch(`${redirect}?code=code-1&state=${parsed.searchParams.get("state")}`);
    });
    expect(browserOpened).toBe(true);
    expect(access).toBe("at-browser-fresh");
    expect((await store.load(CLIENT_ID))?.refreshToken).toBe("rt-browser-fresh");
  });

  it("probes storage on a dedicated probe key so a concurrent login on the real key is never overwritten", async () => {
    const inner = new MemoryNativeTokenStore();
    const saves: string[] = [];
    const clears: string[] = [];
    let probeLength = 0;
    const concurrent: NativeStoredTokens = {
      accessToken: "at-concurrent",
      refreshToken: "rt-concurrent",
      expiresAtMs: Date.now() + 3_600_000,
    };
    const trackingStore = {
      load: (account: string) => inner.load(account),
      save: async (account: string, tokens: NativeStoredTokens) => {
        saves.push(account);
        await inner.save(account, tokens);
        if (tokens.accessToken.startsWith("probe")) {
          probeLength = tokens.accessToken.length;
          await inner.save(CLIENT_ID, concurrent);
        }
      },
      clear: async (account: string) => {
        clears.push(account);
        await inner.clear(account);
      },
    };
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({ error: "server_error" }), { status: 500 }));
    const session = new NativeSignIn({ native: native(), store: trackingStore, fetch: fetchFn as typeof fetch });
    await expect(session.signInDevice(() => undefined)).rejects.toThrow(/500/);
    expect(await inner.load(CLIENT_ID)).toEqual(concurrent);
    expect(saves).not.toContain(CLIENT_ID);
    expect(clears).not.toContain(CLIENT_ID);
    expect(await inner.load(`${CLIENT_ID}-probe`)).toBeUndefined();
    // A token signed with a 4096-bit key is over 3000 characters.
    expect(probeLength).toBeGreaterThanOrEqual(4096);
  });
});
