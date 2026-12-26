import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { KeychainNativeTokenStore, MemoryNativeTokenStore, NativeSignIn } from "./native-sign-in.js";

// Native sign-in when sessions and processes share one stored login.

const CLIENT_ID = "custd-app-env-app-native";
const ISSUER = "https://auth.custd.test";
const fixture = JSON.parse(
  readFileSync(new URL("../../contract-fixtures/native-credential.json", import.meta.url), "utf8"),
) as {
  readable: Record<string, string>;
  readableWithoutRefresh: Record<string, string>;
  unreadable: string[];
};

const keyring = vi.hoisted(() => ({ values: new Map<string, string>() }));
vi.mock("@napi-rs/keyring", () => ({
  // A constructor may return another object, so each Entry is a view of the shared map.
  Entry: function Entry(_service: string, account: string) {
    return {
      getPassword: () => keyring.values.get(account) ?? null,
      setPassword: (password: string) => keyring.values.set(account, password),
      deletePassword: () => keyring.values.delete(account),
    };
  },
}));

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function expiringStore(): Promise<MemoryNativeTokenStore> {
  const store = new MemoryNativeTokenStore();
  await store.save(CLIENT_ID, { accessToken: "old", refreshToken: "rt-0", expiresAtMs: 0 });
  return store;
}

/** A session whose token requests run `onRequest` before they are answered. */
function session(store: MemoryNativeTokenStore, onRequest: () => Promise<unknown>, signInTimeoutMs?: number) {
  let requests = 0;
  return new NativeSignIn({
    native: {
      issuer: ISSUER,
      authorizationEndpoint: `${ISSUER}/oauth2/auth`,
      tokenEndpoint: `${ISSUER}/oauth2/token`,
      clientId: CLIENT_ID,
      audience: "app-native",
      redirectUris: ["http://localhost/callback"],
    },
    store,
    signInTimeoutMs,
    fetch: (async () => {
      requests += 1;
      const answer = { access_token: `at-${requests}`, refresh_token: `rt-${requests}`, expires_in: 3600 };
      await onRequest();
      return new Response(JSON.stringify(answer));
    }) as typeof fetch,
  });
}

const noBrowser = () => {
  throw new Error("the browser must not open");
};

describe("a shared login", () => {
  it("stays signed out when sign-out happens during a refresh", async () => {
    const store = await expiringStore();
    const refresh = session(store, () => sleep(50)).accessToken();
    await sleep(20);
    await session(store, async () => undefined).signOut();
    await refresh.catch(() => undefined);
    expect(await store.load(CLIENT_ID)).toBeUndefined();
  });

  it("keeps what another writer stored during a refresh", async () => {
    // A version without the shared lock writes while this refresh is running.
    const other = { accessToken: "other", refreshToken: "rt-other", expiresAtMs: Date.now() + 3_600_000 };
    const store = await expiringStore();
    expect(await session(store, () => store.save(CLIENT_ID, other)).accessToken()).toBe("other");
    expect(await store.load(CLIENT_ID)).toEqual(other);

    await store.save(CLIENT_ID, { accessToken: "old", refreshToken: "rt-0", expiresAtMs: 0 });
    await expect(session(store, () => store.clear(CLIENT_ID)).accessToken()).rejects.toThrow(/not signed in/);
    expect(await store.load(CLIENT_ID)).toBeUndefined();
  });

  it("is refreshed once by sessions that need it together, also through signIn", async () => {
    const store = await expiringStore();
    const refresh = vi.fn(() => sleep(10));
    const first = session(store, refresh);
    const second = session(store, refresh);
    const answers = await Promise.all([first.accessToken(), second.accessToken(), first.accessToken()]);
    expect(answers).toEqual(["at-1", "at-1", "at-1"]);
    expect(refresh).toHaveBeenCalledTimes(1);

    let running = 0;
    const alone = session(store, async () => {
      running += 1;
      expect(running, "two sign-ins sent the same refresh token").toBe(1);
      await sleep(10);
      running -= 1;
    });
    await Promise.all([alone.signIn(noBrowser), alone.signIn(noBrowser), alone.signIn(noBrowser)]);
  });
});

describe("the browser callback", () => {
  afterEach(() => vi.restoreAllMocks());

  it("ignores a wrong state and leaves neither the lock nor a timer behind", async () => {
    const store = new MemoryNativeTokenStore();
    const setTimer = vi.spyOn(globalThis, "setTimeout");
    const clearTimer = vi.spyOn(globalThis, "clearTimeout");
    let wrongStatus = 0;
    const answer = async (authorizationUrl: string) => {
      // The person takes their time: another session can use the login meanwhile.
      await session(store, async () => undefined).signOut();
      const query = new URL(authorizationUrl).searchParams;
      const callback = query.get("redirect_uri");
      wrongStatus = (await fetch(`${callback}?code=evil&state=wrong`)).status;
      await fetch(`${callback}?code=code-1&state=${query.get("state")}`);
    };
    const entry = session(store, async () => undefined, 54_321);
    expect(await entry.signIn((url) => void answer(url))).toBe("at-1");
    expect(wrongStatus).toBe(400);
    const timeout = setTimer.mock.results[setTimer.mock.calls.findIndex((call) => call[1] === 54_321)];
    expect(clearTimer.mock.calls.flat()).toContain(timeout?.value);
  });
});

describe("the stored credential", () => {
  it("has one format for every SDK and still reads the earlier ones", async () => {
    const store = new KeychainNativeTokenStore("custd-sdk-test");
    for (const [group, refreshToken] of [
      [fixture.readable, "rt-1"],
      [fixture.readableWithoutRefresh, undefined],
    ] as const) {
      for (const [name, encoded] of Object.entries(group)) {
        keyring.values.set(CLIENT_ID, encoded);
        const tokens = await store.load(CLIENT_ID);
        expect(tokens, name).toEqual({ accessToken: "at-1", refreshToken, expiresAtMs: 1_766_780_000_000 });
        if (tokens) await store.save(CLIENT_ID, tokens);
        expect(JSON.parse(keyring.values.get(CLIENT_ID) ?? ""), name).toEqual(JSON.parse(group.shared ?? ""));
      }
    }
  });

  it("counts as signed out when it cannot be read", async () => {
    for (const encoded of fixture.unreadable) {
      keyring.values.set(CLIENT_ID, encoded);
      expect(await new KeychainNativeTokenStore("custd-sdk-test").load(CLIENT_ID), encoded).toBeUndefined();
    }
  });
});
