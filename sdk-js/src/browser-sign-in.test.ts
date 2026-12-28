import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BrowserSignIn,
  type BrowserSignInConfig,
  createSignInCodeChallenge,
  SIGN_IN_ERROR_CODES,
  SIGN_IN_STATUSES,
  SignInError,
  type SignInStorage,
  signInConfigFromDiscovery,
} from "./browser-sign-in";

const ISSUER = "https://auth.example.com/";
const REDIRECT_URI = "https://app.example.com/callback";

function memoryStorage(): SignInStorage & { items: Map<string, string> } {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value);
    },
    removeItem: (key) => {
      items.delete(key);
    },
  };
}

function enumerableStorage(): Storage & { items: Map<string, string> } {
  const items = new Map<string, string>();
  return {
    items,
    get length() {
      return items.size;
    },
    key: (index: number) => [...items.keys()][index] ?? null,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => {
      items.set(key, value);
    },
    removeItem: (key: string) => {
      items.delete(key);
    },
    clear: () => {
      items.clear();
    },
  };
}

function tokenResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function setup(fetchImpl: BrowserSignInConfig["fetch"] = vi.fn()) {
  const storage = memoryStorage();
  const navigate = vi.fn();
  const signIn = new BrowserSignIn({
    issuer: ISSUER,
    authorizationEndpoint: "https://auth.example.com/oauth2/auth",
    tokenEndpoint: "https://auth.example.com/oauth2/token",
    endSessionEndpoint: "https://auth.example.com/oauth2/sessions/logout",
    clientId: "app-client",
    redirectUri: REDIRECT_URI,
    storage,
    fetch: fetchImpl,
    now: () => 1_000_000,
    navigate,
  });
  return { signIn, storage, navigate };
}

async function startAndCallback(signIn: BrowserSignIn): Promise<string> {
  const start = await signIn.startSignIn({ returnTo: "/items" });
  const state = new URL(start.authorizationUrl).searchParams.get("state");
  return `${REDIRECT_URI}?code=auth-code&state=${state}`;
}

describe("BrowserSignIn", () => {
  it("derives the RFC 7636 S256 challenge from the verifier", async () => {
    await expect(createSignInCodeChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).resolves.toBe(
      "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
    );
  });

  it("builds the authorize URL with an S256 challenge of the stored verifier", async () => {
    const { signIn, storage } = setup();
    const start = await signIn.startSignIn();
    const url = new URL(start.authorizationUrl);
    const pending = JSON.parse([...storage.items.values()][0] ?? "{}");

    expect(url.origin + url.pathname).toBe("https://auth.example.com/oauth2/auth");
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("client_id")).toBe("app-client");
    expect(url.searchParams.get("redirect_uri")).toBe(REDIRECT_URI);
    expect(url.searchParams.get("scope")).toBe("openid profile email offline_access");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("state")).toBe(pending.state);
    expect(url.searchParams.get("code_challenge")).toBe(await createSignInCodeChallenge(pending.codeVerifier));
  });

  it("sends the audience on the authorize request only when one is configured", async () => {
    const withoutAudience = new URL((await setup().signIn.startSignIn()).authorizationUrl);
    expect(withoutAudience.searchParams.has("audience")).toBe(false);

    const signIn = new BrowserSignIn({
      issuer: ISSUER,
      authorizationEndpoint: "https://auth.example.com/oauth2/auth",
      tokenEndpoint: "https://auth.example.com/oauth2/token",
      clientId: "app-client",
      audience: "app-web",
      redirectUri: REDIRECT_URI,
      storage: memoryStorage(),
    });
    const withAudience = new URL((await signIn.startSignIn()).authorizationUrl);
    expect(withAudience.searchParams.get("audience")).toBe("app-web");
  });

  it("sends organisation_id and prompt on the authorize request when provided", async () => {
    const { signIn } = setup();
    const blank = new URL((await signIn.startSignIn({ organisationId: "   " })).authorizationUrl);
    expect(blank.searchParams.has("organisation_id")).toBe(false);
    expect(blank.searchParams.has("prompt")).toBe(false);

    const hinted = new URL(
      (await signIn.startSignIn({ organisationId: "  org-beta  ", prompt: "select_account" })).authorizationUrl,
    );
    expect(hinted.searchParams.get("organisation_id")).toBe("org-beta");
    expect(hinted.searchParams.get("prompt")).toBe("select_account");

    const login = new URL((await signIn.startSignIn({ prompt: "login" })).authorizationUrl);
    expect(login.searchParams.has("organisation_id")).toBe(false);
    expect(login.searchParams.get("prompt")).toBe("login");
  });

  it("refuses a callback whose state does not match and clears the pending sign-in", async () => {
    const fetchMock = vi.fn();
    const { signIn, storage } = setup(fetchMock);
    await signIn.startSignIn();

    const error = await signIn.completeSignIn(`${REDIRECT_URI}?code=auth-code&state=forged`).catch((e) => e);

    expect(error).toBeInstanceOf(SignInError);
    expect(error.code).toBe(SIGN_IN_ERROR_CODES.stateMismatch);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(storage.items.size).toBe(0);
  });

  it("exchanges the code for a token set and stores the session", async () => {
    const fetchMock = vi.fn(async () =>
      tokenResponse({
        access_token: "access-1",
        token_type: "bearer",
        expires_in: 3600,
        refresh_token: "refresh-1",
        id_token: "id-1",
        scope: "openid profile offline_access",
      }),
    );
    const { signIn } = setup(fetchMock);
    const callback = await startAndCallback(signIn);

    const result = await signIn.completeSignIn(callback);

    expect(result.returnTo).toBe("/items");
    expect(result.session).toEqual({
      accessToken: "access-1",
      tokenType: "bearer",
      expiresAtMs: 1_000_000 + 3_600_000,
      refreshToken: "refresh-1",
      idToken: "id-1",
      scopes: ["openid", "profile", "offline_access"],
    });
    expect(signIn.currentSession()).toEqual(result.session);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const body = new URLSearchParams(String(init.body));
    expect(url).toBe("https://auth.example.com/oauth2/token");
    expect(body.get("grant_type")).toBe("authorization_code");
    expect(body.get("code")).toBe("auth-code");
    expect(body.get("client_id")).toBe("app-client");
    expect(body.get("redirect_uri")).toBe(REDIRECT_URI);
    expect(body.get("code_verifier")).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("refreshes the session and keeps the refresh token when none is rotated", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        tokenResponse({ access_token: "access-1", token_type: "bearer", expires_in: 60, refresh_token: "refresh-1" }),
      )
      .mockResolvedValueOnce(tokenResponse({ access_token: "access-2", token_type: "bearer", expires_in: 60 }));
    const { signIn } = setup(fetchMock);
    await signIn.completeSignIn(await startAndCallback(signIn));

    const refreshed = await signIn.refreshSession();

    expect(refreshed.accessToken).toBe("access-2");
    expect(refreshed.refreshToken).toBe("refresh-1");
    const body = new URLSearchParams(String((fetchMock.mock.calls[1] as unknown as [string, RequestInit])[1].body));
    expect(body.get("grant_type")).toBe("refresh_token");
    expect(body.get("refresh_token")).toBe("refresh-1");
    expect(signIn.currentSession()?.accessToken).toBe("access-2");
  });

  it("signs out by clearing storage and sending the browser to the end-session URL", async () => {
    const fetchMock = vi.fn(async () =>
      tokenResponse({ access_token: "access-1", token_type: "bearer", expires_in: 60, id_token: "id-1" }),
    );
    const { signIn, storage, navigate } = setup(fetchMock);
    await signIn.completeSignIn(await startAndCallback(signIn));
    await signIn.startSignIn();

    const result = signIn.signOut({ postLogoutRedirectUri: "https://app.example.com/" });

    expect(storage.items.size).toBe(0);
    expect(signIn.currentSession()).toBeNull();
    const url = new URL(result.endSessionUrl ?? "");
    expect(url.searchParams.get("id_token_hint")).toBe("id-1");
    expect(url.searchParams.get("post_logout_redirect_uri")).toBe("https://app.example.com/");
    expect(navigate).toHaveBeenCalledWith(result.endSessionUrl);
  });

  it("keeps the sign-in ID token for sign-out when a refresh returns one without a session id", async () => {
    const idToken = (claims: Record<string, unknown>) =>
      `e30.${btoa(JSON.stringify(claims)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_")}.sig`;
    const signedIn = idToken({ sub: "u-1", sid: "session-1" });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        tokenResponse({
          access_token: "a-1",
          token_type: "bearer",
          expires_in: 60,
          refresh_token: "r-1",
          id_token: signedIn,
        }),
      )
      .mockResolvedValueOnce(
        tokenResponse({ access_token: "a-2", token_type: "bearer", expires_in: 60, id_token: idToken({ sub: "u-1" }) }),
      );
    const { signIn } = setup(fetchMock);
    await signIn.completeSignIn(await startAndCallback(signIn));
    await signIn.refreshSession();

    const url = new URL(signIn.signOut().endSessionUrl ?? "");
    expect(url.searchParams.get("id_token_hint")).toBe(signedIn);
  });

  it("reports a failed token exchange without the response body", async () => {
    const fetchMock = vi.fn(async () => tokenResponse({ error: "invalid_grant", secret: "do-not-leak" }, 400));
    const { signIn } = setup(fetchMock);

    const error = await signIn.completeSignIn(await startAndCallback(signIn)).catch((e) => e);

    expect(error.code).toBe(SIGN_IN_ERROR_CODES.tokenRequestFailed);
    expect(error.oauthError).toBe("invalid_grant");
    expect(error.message).not.toContain("do-not-leak");
  });
});

describe("BrowserSignIn.restore", () => {
  it("completes a redirect once and notifies subscribers of signing-in then signed-in", async () => {
    const fetchMock = vi.fn(async () =>
      tokenResponse({ access_token: "access-1", token_type: "bearer", expires_in: 60 }),
    );
    const { signIn } = setup(fetchMock);
    const callback = await startAndCallback(signIn);
    const statuses: string[] = [];
    signIn.subscribe(() => statuses.push(signIn.getState().status));

    const [first, second] = await Promise.all([signIn.restore(callback), signIn.restore(callback)]);

    expect(first.returnTo).toBe("/items");
    expect(second.state.status).toBe(SIGN_IN_STATUSES.signedIn);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(statuses[0]).toBe(SIGN_IN_STATUSES.signingIn);
    expect(statuses[statuses.length - 1]).toBe(SIGN_IN_STATUSES.signedIn);
  });
});

describe("BrowserSignIn state", () => {
  it("publishes signing-in and navigates to the authorize URL", async () => {
    const { signIn, navigate } = setup();

    const started = signIn.signIn();
    expect(signIn.getState().status).toBe(SIGN_IN_STATUSES.signingIn);
    await started;

    expect(String(navigate.mock.calls[0]?.[0])).toMatch(/^https:\/\/auth\.example\.com\/oauth2\/auth\?/);
  });

  it("ends in an error state when a redirect carries a forged state", async () => {
    const { signIn } = setup();
    await signIn.startSignIn();

    const result = await signIn.restore(`${REDIRECT_URI}?code=auth-code&state=forged`);

    expect(result.state.status).toBe(SIGN_IN_STATUSES.error);
    expect(result.state.status === SIGN_IN_STATUSES.error && result.state.error.code).toBe(
      SIGN_IN_ERROR_CODES.stateMismatch,
    );
  });

  it("refreshes an expired session on restore and drops it when refresh fails", async () => {
    const expired = JSON.stringify({
      accessToken: "old",
      tokenType: "bearer",
      expiresAtMs: 1,
      refreshToken: "refresh-1",
      scopes: ["openid"],
    });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(tokenResponse({ access_token: "access-2", token_type: "bearer", expires_in: 60 }))
      .mockResolvedValueOnce(tokenResponse({ error: "invalid_grant" }, 400));
    const { signIn, storage } = setup(fetchMock);
    storage.setItem("custd:sign-in:app-client:session", expired);

    expect((await signIn.restore("https://app.example.com/")).state.status).toBe(SIGN_IN_STATUSES.signedIn);
    storage.setItem("custd:sign-in:app-client:session", expired);
    const failed = await signIn.restore("https://app.example.com/");

    expect(failed.state.status).toBe(SIGN_IN_STATUSES.error);
    expect(signIn.currentSession()).toBeNull();
  });

  it("preserves stored tokens on transient network errors and 503 during refresh and restore", async () => {
    const expiredSession = {
      accessToken: "old",
      tokenType: "bearer",
      expiresAtMs: 1,
      refreshToken: "refresh-1",
      scopes: ["openid"],
    };
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockResolvedValueOnce(tokenResponse({ error: "server_error" }, 503))
      .mockResolvedValueOnce(tokenResponse({ error: "temporarily_unavailable" }, 503));
    const { signIn, storage } = setup(fetchMock);
    storage.setItem("custd:sign-in:app-client:session", JSON.stringify(expiredSession));

    await expect(signIn.refreshSession()).rejects.toThrow(/offline/);
    expect(signIn.currentSession()).toEqual(expiredSession);

    await expect(signIn.refreshSession()).rejects.toMatchObject({
      code: SIGN_IN_ERROR_CODES.tokenRequestFailed,
      status: 503,
    });
    expect(signIn.currentSession()).toEqual(expiredSession);

    const restored = await signIn.restore("https://app.example.com/");
    expect(restored.state.status).toBe(SIGN_IN_STATUSES.error);
    expect(signIn.currentSession()).toEqual(expiredSession);
  });

  it("clears stored tokens on invalid_grant (400/401) when the stored refresh token still matches", async () => {
    const expiredSession = {
      accessToken: "old",
      tokenType: "bearer",
      expiresAtMs: 1,
      refreshToken: "refresh-revoked",
      scopes: ["openid"],
    };
    const fetchMock = vi.fn().mockResolvedValueOnce(tokenResponse({ error: "invalid_grant" }, 401));
    const { signIn, storage } = setup(fetchMock);
    storage.setItem("custd:sign-in:app-client:session", JSON.stringify(expiredSession));

    await expect(signIn.refreshSession()).rejects.toMatchObject({
      code: SIGN_IN_ERROR_CODES.tokenRequestFailed,
      oauthError: "invalid_grant",
      status: 401,
    });
    expect(signIn.currentSession()).toBeNull();
  });

  it("adopts and returns the newer stored session on invalid_grant when another tab already rotated it", async () => {
    const aliceOrgAIdToken = (sid = "sid-alice") => {
      const enc = (value: Record<string, unknown>) =>
        btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
      return `${enc({ alg: "RS256" })}.${enc({ iss: ISSUER, sub: "alice", organisation_id: "org-a", sid })}.sig`;
    };
    const expiredSession = {
      accessToken: "old",
      tokenType: "bearer",
      expiresAtMs: 1,
      refreshToken: "refresh-1",
      idToken: aliceOrgAIdToken(),
      scopes: ["openid"],
    };
    const rotatedSession = {
      accessToken: "fresh-from-other-tab",
      tokenType: "bearer",
      expiresAtMs: 2_000_000,
      refreshToken: "refresh-2",
      idToken: aliceOrgAIdToken(),
      scopes: ["openid"],
    };
    const fetchMock = vi.fn(async () => {
      storage.setItem("custd:sign-in:app-client:session", JSON.stringify(rotatedSession));
      return tokenResponse({ error: "invalid_grant" }, 400);
    });
    const { signIn, storage } = setup(fetchMock);
    storage.setItem("custd:sign-in:app-client:session", JSON.stringify(expiredSession));

    const session = await signIn.refreshSession();
    expect(session).toEqual(rotatedSession);
    expect(signIn.currentSession()).toEqual(rotatedSession);
    expect(signIn.getState()).toEqual({ status: SIGN_IN_STATUSES.signedIn, session: rotatedSession });

    storage.setItem("custd:sign-in:app-client:session", JSON.stringify(expiredSession));
    const restored = await signIn.restore("https://app.example.com/");
    expect(restored.state).toEqual({ status: SIGN_IN_STATUSES.signedIn, session: rotatedSession });
    expect(signIn.currentSession()).toEqual(rotatedSession);
  });

  it("clears an unexpired session on invalid_grant when no other tab replaced it", async () => {
    const unexpiredRevoked = {
      accessToken: "unexpired-but-revoked",
      tokenType: "bearer",
      expiresAtMs: 2_000_000,
      refreshToken: "refresh-revoked",
      scopes: ["openid"],
    };
    const fetchMock = vi.fn().mockResolvedValueOnce(tokenResponse({ error: "invalid_grant" }, 400));
    const { signIn, storage } = setup(fetchMock);
    storage.setItem("custd:sign-in:app-client:session", JSON.stringify(unexpiredRevoked));

    await expect(signIn.refreshSession()).rejects.toMatchObject({
      code: SIGN_IN_ERROR_CODES.tokenRequestFailed,
      oauthError: "invalid_grant",
      status: 400,
    });
    expect(signIn.currentSession()).toBeNull();
    expect(signIn.getState()).toEqual({ status: SIGN_IN_STATUSES.signedOut });
  });
});

describe("signInConfigFromDiscovery", () => {
  it("reads the sign-in endpoints from the discovery document", () => {
    const config = signInConfigFromDiscovery(
      {
        signIn: {
          issuer: ISSUER,
          authorizationEndpoint: "https://auth.example.com/oauth2/auth",
          tokenEndpoint: "https://auth.example.com/oauth2/token",
          endSessionEndpoint: "https://auth.example.com/oauth2/sessions/logout",
          postLogoutRedirectUri: "https://app.example.com/signed-out",
          clientId: "app-client",
          audience: "app-web",
        },
      },
      { redirectUri: REDIRECT_URI },
    );

    expect(config).toEqual({
      issuer: ISSUER,
      authorizationEndpoint: "https://auth.example.com/oauth2/auth",
      tokenEndpoint: "https://auth.example.com/oauth2/token",
      endSessionEndpoint: "https://auth.example.com/oauth2/sessions/logout",
      postLogoutRedirectUri: "https://app.example.com/signed-out",
      clientId: "app-client",
      audience: "app-web",
      redirectUri: REDIRECT_URI,
    });
    const signIn = new BrowserSignIn({ ...config, storage: memoryStorage(), navigate: vi.fn() });
    const url = new URL(signIn.signOut().endSessionUrl ?? "");
    expect(url.searchParams.get("post_logout_redirect_uri")).toBe("https://app.example.com/signed-out");
  });

  it("refuses a discovery document without sign-in or with an insecure endpoint", () => {
    expect(() => signInConfigFromDiscovery({}, { redirectUri: REDIRECT_URI })).toThrow(SignInError);
    expect(() =>
      signInConfigFromDiscovery(
        {
          signIn: {
            issuer: ISSUER,
            authorizationEndpoint: "http://auth.example.com/oauth2/auth",
            tokenEndpoint: "https://auth.example.com/oauth2/token",
            clientId: "app-client",
          },
        },
        { redirectUri: REDIRECT_URI },
      ),
    ).toThrow(/https/);
  });
});

describe("BrowserSignIn account settings sign-in", () => {
  it("signs in again when hosted settings asks, then reopens settings on the same page", async () => {
    const storage = memoryStorage();
    const navigate = vi.fn();
    const openAccountSettings = vi.fn().mockResolvedValue(undefined);
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(
        tokenResponse({ access_token: "fresh-access", token_type: "Bearer", expires_in: 300, refresh_token: "r" }),
      );
    const signIn = new BrowserSignIn({
      issuer: ISSUER,
      authorizationEndpoint: "https://auth.example.com/oauth2/auth",
      tokenEndpoint: "https://auth.example.com/oauth2/token",
      clientId: "app-client",
      redirectUri: REDIRECT_URI,
      storage,
      fetch: fetchImpl,
      now: () => 1_000_000,
      navigate,
      openAccountSettings,
    });

    await signIn.restore("https://app.example.com/mine?view=all&custd_account=sign_in_again");
    const authorize = new URL(navigate.mock.calls[0]?.[0] as string);
    expect(authorize.origin + authorize.pathname).toBe("https://auth.example.com/oauth2/auth");

    const result = await signIn.restore(`${REDIRECT_URI}?code=c&state=${authorize.searchParams.get("state")}`);
    expect(openAccountSettings).toHaveBeenCalledWith({
      issuer: ISSUER,
      accessToken: "fresh-access",
      returnPath: "/mine?view=all",
      fetch: fetchImpl,
    });
    expect(result.returnTo).toBeUndefined();
  });

  it("settles into an error state when the browser refuses to store the new sign-in", async () => {
    const storage = memoryStorage();
    storage.setItem = () => {
      throw new DOMException("storage is full", "QuotaExceededError");
    };

    const { state } = await openTab({ storage }).restore("https://app.example.com/mine?custd_account=sign_in_again");

    expect(state).toMatchObject({
      status: SIGN_IN_STATUSES.error,
      error: { code: SIGN_IN_ERROR_CODES.tokenRequestFailed },
    });
  });
});

describe("BrowserSignIn cross-tab sync", () => {
  it("updates subscribers on cross-tab sign-out and account switch, and detaches on unsubscribe", () => {
    const fakeWindow = Object.assign(new EventTarget(), {
      location: { href: "https://app.example.com/", pathname: "/", search: "", hash: "" },
    });
    const shared = memoryStorage();
    vi.stubGlobal("window", fakeWindow);
    vi.stubGlobal("localStorage", shared);
    const makeConfig = (): BrowserSignInConfig => ({
      issuer: ISSUER,
      authorizationEndpoint: "https://auth.example.com/oauth2/auth",
      tokenEndpoint: "https://auth.example.com/oauth2/token",
      clientId: "app-client",
      redirectUri: REDIRECT_URI,
      storage: shared,
      now: () => 1_000_000,
    });
    const sessionKey = "custd:sign-in:app-client:session";
    const tab1 = new BrowserSignIn(makeConfig());
    const tab2 = new BrowserSignIn(makeConfig());
    const sessionA = { accessToken: "at-a", tokenType: "Bearer", expiresAtMs: 2_000_000, scopes: ["openid"] };
    const sessionB = { accessToken: "at-b", tokenType: "Bearer", expiresAtMs: 3_000_000, scopes: ["openid"] };

    const seen: string[] = [];
    const unsubscribe = tab2.subscribe(() => {
      const state = tab2.getState();
      seen.push(state.status === SIGN_IN_STATUSES.signedIn ? state.session.accessToken : state.status);
    });

    const emitStorage = (key: string | null) => {
      const event = new Event("storage") as Event & { key: string | null };
      Object.defineProperty(event, "key", { value: key });
      fakeWindow.dispatchEvent(event);
    };

    shared.setItem(sessionKey, JSON.stringify(sessionA));
    emitStorage(sessionKey);
    expect(tab2.getState()).toEqual({ status: SIGN_IN_STATUSES.signedIn, session: sessionA });

    shared.setItem(sessionKey, JSON.stringify(sessionB));
    emitStorage(sessionKey);
    expect(tab2.getState()).toEqual({ status: SIGN_IN_STATUSES.signedIn, session: sessionB });

    tab1.signOut();
    emitStorage(sessionKey);
    expect(tab2.getState()).toEqual({ status: SIGN_IN_STATUSES.signedOut });
    expect(seen).toEqual(["at-a", "at-b", "signed_out"]);

    unsubscribe();
    shared.setItem(sessionKey, JSON.stringify(sessionA));
    emitStorage(sessionKey);
    expect(seen).toEqual(["at-a", "at-b", "signed_out"]);
    vi.unstubAllGlobals();
  });

  function fakeIdToken(claims: Record<string, unknown>): string {
    const enc = (value: Record<string, unknown>) =>
      btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    return `${enc({ alg: "RS256" })}.${enc(claims)}.sig`;
  }

  function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((r) => {
      resolve = r;
    });
    return { promise, resolve };
  }

  it("refuses a refresh result when another tab switched accounts mid-flight", async () => {
    const shared = memoryStorage();
    const pending = deferred<Response>();
    const fetchImpl = vi.fn().mockImplementation(() => pending.promise);
    const aliceToken = fakeIdToken({ iss: ISSUER, sub: "alice", sid: "sid-alice" });
    const bobToken = fakeIdToken({ iss: ISSUER, sub: "bob", sid: "sid-bob" });
    const sessionKey = "custd:sign-in:app-client:session";
    const alice = {
      accessToken: "at-alice-1",
      tokenType: "Bearer",
      expiresAtMs: 1_010_000,
      refreshToken: "rt-alice",
      idToken: aliceToken,
      scopes: ["openid"],
    };
    const bob = {
      accessToken: "at-bob-1",
      tokenType: "Bearer",
      expiresAtMs: 2_000_000,
      refreshToken: "rt-bob",
      idToken: bobToken,
      scopes: ["openid"],
    };
    shared.setItem(sessionKey, JSON.stringify(alice));
    const tabB = new BrowserSignIn({
      issuer: ISSUER,
      authorizationEndpoint: "https://auth.example.com/oauth2/auth",
      tokenEndpoint: "https://auth.example.com/oauth2/token",
      clientId: "app-client",
      redirectUri: REDIRECT_URI,
      storage: shared,
      fetch: fetchImpl,
      now: () => 1_000_000,
    });

    const refreshPromise = tabB.refreshSession();
    shared.setItem(sessionKey, JSON.stringify(bob));
    pending.resolve(tokenResponse({ access_token: "at-alice-2", token_type: "Bearer", expires_in: 3600 }));

    await expect(refreshPromise).rejects.toMatchObject({ code: SIGN_IN_ERROR_CODES.sessionChanged });
    expect(JSON.parse(shared.getItem(sessionKey) ?? "null")).toEqual(bob);
    expect(tabB.getState()).toEqual({ status: SIGN_IN_STATUSES.signedIn, session: bob });
  });

  it("refuses a refresh result when another tab signed out mid-flight", async () => {
    const shared = memoryStorage();
    const pending = deferred<Response>();
    const fetchImpl = vi.fn().mockImplementation(() => pending.promise);
    const sessionKey = "custd:sign-in:app-client:session";
    const alice = {
      accessToken: "at-alice-1",
      tokenType: "Bearer",
      expiresAtMs: 1_010_000,
      refreshToken: "rt-alice",
      idToken: fakeIdToken({ iss: ISSUER, sub: "alice", sid: "sid-alice" }),
      scopes: ["openid"],
    };
    shared.setItem(sessionKey, JSON.stringify(alice));
    const tabB = new BrowserSignIn({
      issuer: ISSUER,
      authorizationEndpoint: "https://auth.example.com/oauth2/auth",
      tokenEndpoint: "https://auth.example.com/oauth2/token",
      clientId: "app-client",
      redirectUri: REDIRECT_URI,
      storage: shared,
      fetch: fetchImpl,
      now: () => 1_000_000,
    });

    const refreshPromise = tabB.refreshSession();
    shared.removeItem(sessionKey);
    pending.resolve(tokenResponse({ access_token: "at-alice-2", token_type: "Bearer", expires_in: 3600 }));

    await expect(refreshPromise).rejects.toMatchObject({ code: SIGN_IN_ERROR_CODES.sessionChanged });
    expect(shared.getItem(sessionKey)).toBeNull();
    expect(tabB.getState()).toEqual({ status: SIGN_IN_STATUSES.signedOut });
  });

  it("does not return another account's session on invalid_grant after a cross-tab switch", async () => {
    const shared = memoryStorage();
    const pending = deferred<Response>();
    const fetchImpl = vi.fn().mockImplementation(() => pending.promise);
    const sessionKey = "custd:sign-in:app-client:session";
    const alice = {
      accessToken: "at-alice-1",
      tokenType: "Bearer",
      expiresAtMs: 1_010_000,
      refreshToken: "rt-alice",
      idToken: fakeIdToken({ iss: ISSUER, sub: "alice", sid: "sid-alice" }),
      scopes: ["openid"],
    };
    const bob = {
      accessToken: "at-bob-1",
      tokenType: "Bearer",
      expiresAtMs: 2_000_000,
      refreshToken: "rt-bob",
      idToken: fakeIdToken({ iss: ISSUER, sub: "bob", sid: "sid-bob" }),
      scopes: ["openid"],
    };
    shared.setItem(sessionKey, JSON.stringify(alice));
    const tabB = new BrowserSignIn({
      issuer: ISSUER,
      authorizationEndpoint: "https://auth.example.com/oauth2/auth",
      tokenEndpoint: "https://auth.example.com/oauth2/token",
      clientId: "app-client",
      redirectUri: REDIRECT_URI,
      storage: shared,
      fetch: fetchImpl,
      now: () => 1_000_000,
    });

    const refreshPromise = tabB.refreshSession();
    shared.setItem(sessionKey, JSON.stringify(bob));
    pending.resolve(tokenResponse({ error: "invalid_grant" }, 400));

    await expect(refreshPromise).rejects.toMatchObject({
      code: SIGN_IN_ERROR_CODES.tokenRequestFailed,
      oauthError: "invalid_grant",
      status: 400,
    });
    expect(JSON.parse(shared.getItem(sessionKey) ?? "null")).toEqual(bob);
    expect(tabB.getState()).toEqual({ status: SIGN_IN_STATUSES.signedIn, session: bob });
  });

  it("refuses a refresh result when the same user switched organisations mid-flight", async () => {
    const shared = memoryStorage();
    const pending = deferred<Response>();
    const fetchImpl = vi.fn().mockImplementation(() => pending.promise);
    const sessionKey = "custd:sign-in:app-client:session";
    const orgA = {
      accessToken: fakeIdToken({ iss: ISSUER, sub: "alice", ext: { organisation_id: "org-a" } }),
      tokenType: "Bearer",
      expiresAtMs: 1_010_000,
      refreshToken: "rt-org-a",
      idToken: fakeIdToken({ iss: ISSUER, sub: "alice", org_id: "org-a", sid: "sid-1" }),
      scopes: ["openid"],
    };
    const orgB = {
      accessToken: fakeIdToken({ iss: ISSUER, sub: "alice", ext: { organisation_id: "org-b" } }),
      tokenType: "Bearer",
      expiresAtMs: 2_000_000,
      refreshToken: "rt-org-b",
      idToken: fakeIdToken({ iss: ISSUER, sub: "alice", org_id: "org-b", sid: "sid-1" }),
      scopes: ["openid"],
    };
    shared.setItem(sessionKey, JSON.stringify(orgA));
    const tabB = new BrowserSignIn({
      issuer: ISSUER,
      authorizationEndpoint: "https://auth.example.com/oauth2/auth",
      tokenEndpoint: "https://auth.example.com/oauth2/token",
      clientId: "app-client",
      redirectUri: REDIRECT_URI,
      storage: shared,
      fetch: fetchImpl,
      now: () => 1_000_000,
    });

    const refreshPromise = tabB.refreshSession();
    shared.setItem(sessionKey, JSON.stringify(orgB));
    pending.resolve(tokenResponse({ access_token: "at-org-a-stale", token_type: "Bearer", expires_in: 3600 }));

    await expect(refreshPromise).rejects.toMatchObject({ code: SIGN_IN_ERROR_CODES.sessionChanged });
    expect(JSON.parse(shared.getItem(sessionKey) ?? "null")).toEqual(orgB);
    expect(tabB.getState()).toEqual({ status: SIGN_IN_STATUSES.signedIn, session: orgB });
  });

  it("detects cross-tab organisation switch via accessToken ext.organisation_id and sid even when idToken sub/iss match", async () => {
    const shared = memoryStorage();
    const sessionKey = "custd:sign-in:app-client:session";

    // Case 1: organisation_id only in accessToken.ext
    const pendingExt = deferred<Response>();
    const orgAExt = {
      accessToken: fakeIdToken({ iss: ISSUER, sub: "alice", ext: { organisation_id: "org-a" } }),
      tokenType: "Bearer",
      expiresAtMs: 1_010_000,
      refreshToken: "rt-org-a",
      idToken: fakeIdToken({ iss: ISSUER, sub: "alice" }),
      scopes: ["openid"],
    };
    const orgBExt = {
      accessToken: fakeIdToken({ iss: ISSUER, sub: "alice", ext: { organisation_id: "org-b" } }),
      tokenType: "Bearer",
      expiresAtMs: 2_000_000,
      refreshToken: "rt-org-b",
      idToken: fakeIdToken({ iss: ISSUER, sub: "alice" }),
      scopes: ["openid"],
    };
    shared.setItem(sessionKey, JSON.stringify(orgAExt));
    const tabExt = new BrowserSignIn({
      issuer: ISSUER,
      authorizationEndpoint: "https://auth.example.com/oauth2/auth",
      tokenEndpoint: "https://auth.example.com/oauth2/token",
      clientId: "app-client",
      redirectUri: REDIRECT_URI,
      storage: shared,
      fetch: vi.fn().mockImplementation(() => pendingExt.promise),
      now: () => 1_000_000,
    });
    const extPromise = tabExt.refreshSession();
    shared.setItem(sessionKey, JSON.stringify(orgBExt));
    pendingExt.resolve(tokenResponse({ access_token: "at-stale", token_type: "Bearer", expires_in: 3600 }));
    await expect(extPromise).rejects.toMatchObject({ code: SIGN_IN_ERROR_CODES.sessionChanged });
    expect(JSON.parse(shared.getItem(sessionKey) ?? "null")).toEqual(orgBExt);

    // Case 2: sid changed on same user (e.g. re-sign-in / org switch)
    const pendingSid = deferred<Response>();
    const sessionSidA = {
      accessToken: "at-1",
      tokenType: "Bearer",
      expiresAtMs: 1_010_000,
      refreshToken: "rt-1",
      idToken: fakeIdToken({ iss: ISSUER, sub: "alice", sid: "sid-a" }),
      scopes: ["openid"],
    };
    const sessionSidB = {
      accessToken: "at-2",
      tokenType: "Bearer",
      expiresAtMs: 2_000_000,
      refreshToken: "rt-2",
      idToken: fakeIdToken({ iss: ISSUER, sub: "alice", sid: "sid-b" }),
      scopes: ["openid"],
    };
    shared.setItem(sessionKey, JSON.stringify(sessionSidA));
    const tabSid = new BrowserSignIn({
      issuer: ISSUER,
      authorizationEndpoint: "https://auth.example.com/oauth2/auth",
      tokenEndpoint: "https://auth.example.com/oauth2/token",
      clientId: "app-client",
      redirectUri: REDIRECT_URI,
      storage: shared,
      fetch: vi.fn().mockImplementation(() => pendingSid.promise),
      now: () => 1_000_000,
    });
    const sidPromise = tabSid.refreshSession();
    shared.setItem(sessionKey, JSON.stringify(sessionSidB));
    pendingSid.resolve(tokenResponse({ error: "invalid_grant" }, 400));
    await expect(sidPromise).rejects.toMatchObject({
      code: SIGN_IN_ERROR_CODES.tokenRequestFailed,
      oauthError: "invalid_grant",
    });
    expect(JSON.parse(shared.getItem(sessionKey) ?? "null")).toEqual(sessionSidB);
  });

  it("guards against cross-user and cross-org overwrites when idToken is absent using accessToken claims or fail-closed", async () => {
    const shared = memoryStorage();
    const sessionKey = "custd:sign-in:app-client:session";
    const makeTab = (fetchImpl: BrowserSignInConfig["fetch"]) =>
      new BrowserSignIn({
        issuer: ISSUER,
        authorizationEndpoint: "https://auth.example.com/oauth2/auth",
        tokenEndpoint: "https://auth.example.com/oauth2/token",
        clientId: "app-client",
        redirectUri: REDIRECT_URI,
        storage: shared,
        fetch: fetchImpl,
        now: () => 1_000_000,
      });

    // 1. No idToken, JWT accessToken switches org (alice org-a -> alice org-b): refuses overwrite.
    const pendingOrg = deferred<Response>();
    const noIdOrgA = {
      accessToken: fakeIdToken({ iss: ISSUER, sub: "alice", ext: { organisation_id: "org-a" } }),
      tokenType: "Bearer",
      expiresAtMs: 1_010_000,
      refreshToken: "rt-a",
      scopes: ["offline_access"],
    };
    const noIdOrgB = {
      accessToken: fakeIdToken({ iss: ISSUER, sub: "alice", ext: { organisation_id: "org-b" } }),
      tokenType: "Bearer",
      expiresAtMs: 2_000_000,
      refreshToken: "rt-b",
      scopes: ["offline_access"],
    };
    shared.setItem(sessionKey, JSON.stringify(noIdOrgA));
    const tabOrg = makeTab(vi.fn().mockImplementation(() => pendingOrg.promise));
    const orgPromise = tabOrg.refreshSession();
    shared.setItem(sessionKey, JSON.stringify(noIdOrgB));
    pendingOrg.resolve(tokenResponse({ access_token: "at-stale-org-a", token_type: "Bearer", expires_in: 3600 }));
    await expect(orgPromise).rejects.toMatchObject({ code: SIGN_IN_ERROR_CODES.sessionChanged });
    expect(JSON.parse(shared.getItem(sessionKey) ?? "null")).toEqual(noIdOrgB);

    // 2. No idToken, JWT accessToken switches user (alice -> bob): refuses overwrite.
    const pendingUser = deferred<Response>();
    const noIdBob = {
      accessToken: fakeIdToken({ iss: ISSUER, sub: "bob", ext: { organisation_id: "org-a" } }),
      tokenType: "Bearer",
      expiresAtMs: 2_000_000,
      refreshToken: "rt-bob",
      scopes: ["offline_access"],
    };
    shared.setItem(sessionKey, JSON.stringify(noIdOrgA));
    const tabUser = makeTab(vi.fn().mockImplementation(() => pendingUser.promise));
    const userPromise = tabUser.refreshSession();
    shared.setItem(sessionKey, JSON.stringify(noIdBob));
    pendingUser.resolve(tokenResponse({ access_token: "at-stale-alice", token_type: "Bearer", expires_in: 3600 }));
    await expect(userPromise).rejects.toMatchObject({ code: SIGN_IN_ERROR_CODES.sessionChanged });
    expect(JSON.parse(shared.getItem(sessionKey) ?? "null")).toEqual(noIdBob);

    // 3. No idToken, JWT accessToken stays same user + same org: invalid_grant adopts rotated session.
    const pendingRotated = deferred<Response>();
    const noIdOrgARotated = {
      accessToken: fakeIdToken({ iss: ISSUER, sub: "alice", ext: { organisation_id: "org-a" }, jti: "2" }),
      tokenType: "Bearer",
      expiresAtMs: 2_000_000,
      refreshToken: "rt-a-2",
      scopes: ["offline_access"],
    };
    shared.setItem(sessionKey, JSON.stringify(noIdOrgA));
    const tabRotated = makeTab(vi.fn().mockImplementation(() => pendingRotated.promise));
    const rotatedPromise = tabRotated.refreshSession();
    shared.setItem(sessionKey, JSON.stringify(noIdOrgARotated));
    pendingRotated.resolve(tokenResponse({ error: "invalid_grant" }, 400));
    await expect(rotatedPromise).resolves.toEqual(noIdOrgARotated);

    // 4. No idToken and opaque accessTokens (unidentifiable): fails closed when tokens changed.
    const pendingOpaque = deferred<Response>();
    const opaqueA = {
      accessToken: "opaque-a",
      tokenType: "Bearer",
      expiresAtMs: 1_010_000,
      refreshToken: "rt-opaque-a",
      scopes: ["offline_access"],
    };
    const opaqueB = {
      accessToken: "opaque-b",
      tokenType: "Bearer",
      expiresAtMs: 2_000_000,
      refreshToken: "rt-opaque-b",
      scopes: ["offline_access"],
    };
    shared.setItem(sessionKey, JSON.stringify(opaqueA));
    const tabOpaque = makeTab(vi.fn().mockImplementation(() => pendingOpaque.promise));
    const opaquePromise = tabOpaque.refreshSession();
    shared.setItem(sessionKey, JSON.stringify(opaqueB));
    pendingOpaque.resolve(tokenResponse({ access_token: "opaque-a-stale", token_type: "Bearer", expires_in: 3600 }));
    await expect(opaquePromise).rejects.toMatchObject({ code: SIGN_IN_ERROR_CODES.sessionChanged });
    expect(JSON.parse(shared.getItem(sessionKey) ?? "null")).toEqual(opaqueB);
  });

  it("keeps signed_in state during restore when another tab switched accounts before invalid_grant or stale 200", async () => {
    const shared = memoryStorage();
    const sessionKey = "custd:sign-in:app-client:session";
    const alice = {
      accessToken: "at-alice-1",
      tokenType: "Bearer",
      expiresAtMs: 1_010_000,
      refreshToken: "rt-alice",
      idToken: fakeIdToken({ iss: ISSUER, sub: "alice", sid: "sid-alice" }),
      scopes: ["openid"],
    };
    const bob = {
      accessToken: "at-bob-1",
      tokenType: "Bearer",
      expiresAtMs: 2_000_000,
      refreshToken: "rt-bob",
      idToken: fakeIdToken({ iss: ISSUER, sub: "bob", sid: "sid-bob" }),
      scopes: ["openid"],
    };

    // Case 1: invalid_grant after concurrent tab switched to live bob session.
    const pendingInvalidGrant = deferred<Response>();
    shared.setItem(sessionKey, JSON.stringify(alice));
    const tabInvalidGrant = new BrowserSignIn({
      issuer: ISSUER,
      authorizationEndpoint: "https://auth.example.com/oauth2/auth",
      tokenEndpoint: "https://auth.example.com/oauth2/token",
      clientId: "app-client",
      redirectUri: REDIRECT_URI,
      storage: shared,
      fetch: vi.fn().mockImplementation(() => pendingInvalidGrant.promise),
      now: () => 1_000_000,
    });
    const observedStatuses: string[] = [];
    tabInvalidGrant.subscribe(() => observedStatuses.push(tabInvalidGrant.getState().status));

    const restorePromise = tabInvalidGrant.restore("https://app.example.com/");
    shared.setItem(sessionKey, JSON.stringify(bob));
    pendingInvalidGrant.resolve(tokenResponse({ error: "invalid_grant" }, 400));

    const restored = await restorePromise;
    expect(restored.state).toEqual({ status: SIGN_IN_STATUSES.signedIn, session: bob });
    expect(tabInvalidGrant.getState()).toEqual({ status: SIGN_IN_STATUSES.signedIn, session: bob });
    expect(observedStatuses).toEqual([SIGN_IN_STATUSES.signedIn]);

    // Case 2: stale 200 (sessionChanged) after concurrent tab switched to live bob session.
    const pendingStale = deferred<Response>();
    shared.setItem(sessionKey, JSON.stringify(alice));
    const tabStale = new BrowserSignIn({
      issuer: ISSUER,
      authorizationEndpoint: "https://auth.example.com/oauth2/auth",
      tokenEndpoint: "https://auth.example.com/oauth2/token",
      clientId: "app-client",
      redirectUri: REDIRECT_URI,
      storage: shared,
      fetch: vi.fn().mockImplementation(() => pendingStale.promise),
      now: () => 1_000_000,
    });
    const staleRestore = tabStale.restore("https://app.example.com/");
    shared.setItem(sessionKey, JSON.stringify(bob));
    pendingStale.resolve(tokenResponse({ access_token: "at-alice-stale", token_type: "Bearer", expires_in: 3600 }));

    const restoredAfterStale = await staleRestore;
    expect(restoredAfterStale.state).toEqual({ status: SIGN_IN_STATUSES.signedIn, session: bob });
    expect(tabStale.getState()).toEqual({ status: SIGN_IN_STATUSES.signedIn, session: bob });
  });

  it("fails closed during restore on invalid_grant when the reloaded session is expired or missing", async () => {
    const shared = memoryStorage();
    const sessionKey = "custd:sign-in:app-client:session";
    const alice = {
      accessToken: "at-alice-1",
      tokenType: "Bearer",
      expiresAtMs: 1_010_000,
      refreshToken: "rt-alice",
      idToken: fakeIdToken({ iss: ISSUER, sub: "alice", sid: "sid-alice" }),
      scopes: ["openid"],
    };
    const expiredBob = {
      accessToken: "at-bob-expired",
      tokenType: "Bearer",
      expiresAtMs: 999_000,
      refreshToken: "rt-bob",
      idToken: fakeIdToken({ iss: ISSUER, sub: "bob", sid: "sid-bob" }),
      scopes: ["openid"],
    };
    const expiredRotatedAlice = {
      accessToken: "at-alice-expired",
      tokenType: "Bearer",
      expiresAtMs: 999_000,
      refreshToken: "rt-alice-2",
      idToken: fakeIdToken({ iss: ISSUER, sub: "alice", sid: "sid-alice" }),
      scopes: ["openid"],
    };

    const makeTab = (fetchImpl: BrowserSignInConfig["fetch"]) =>
      new BrowserSignIn({
        issuer: ISSUER,
        authorizationEndpoint: "https://auth.example.com/oauth2/auth",
        tokenEndpoint: "https://auth.example.com/oauth2/token",
        clientId: "app-client",
        redirectUri: REDIRECT_URI,
        storage: shared,
        fetch: fetchImpl,
        now: () => 1_000_000,
      });

    // Expired different account: fail closed.
    const pendingExpiredBob = deferred<Response>();
    shared.setItem(sessionKey, JSON.stringify(alice));
    const tab1 = makeTab(vi.fn().mockImplementation(() => pendingExpiredBob.promise));
    const p1 = tab1.restore("https://app.example.com/");
    shared.setItem(sessionKey, JSON.stringify(expiredBob));
    pendingExpiredBob.resolve(tokenResponse({ error: "invalid_grant" }, 400));
    expect((await p1).state.status).toBe(SIGN_IN_STATUSES.error);

    // Expired rotated same account: fail closed (do not adopt expired token).
    const pendingExpiredAlice = deferred<Response>();
    shared.setItem(sessionKey, JSON.stringify(alice));
    const tab2 = makeTab(vi.fn().mockImplementation(() => pendingExpiredAlice.promise));
    const p2 = tab2.refreshSession();
    shared.setItem(sessionKey, JSON.stringify(expiredRotatedAlice));
    pendingExpiredAlice.resolve(tokenResponse({ error: "invalid_grant" }, 400));
    await expect(p2).rejects.toMatchObject({ oauthError: "invalid_grant" });

    // Missing session (signed out in another tab): fail closed in restore.
    const pendingMissing = deferred<Response>();
    shared.setItem(sessionKey, JSON.stringify(alice));
    const tab3 = makeTab(vi.fn().mockImplementation(() => pendingMissing.promise));
    const p3 = tab3.restore("https://app.example.com/");
    shared.removeItem(sessionKey);
    pendingMissing.resolve(tokenResponse({ error: "invalid_grant" }, 400));
    expect((await p3).state.status).toBe(SIGN_IN_STATUSES.error);
  });

  it("adopts same-account rotated session on invalid_grant when idToken presence differs or accessToken is opaque", async () => {
    const shared = memoryStorage();
    const sessionKey = "custd:sign-in:app-client:session";
    const makeTab = (fetchImpl: BrowserSignInConfig["fetch"]) =>
      new BrowserSignIn({
        issuer: ISSUER,
        authorizationEndpoint: "https://auth.example.com/oauth2/auth",
        tokenEndpoint: "https://auth.example.com/oauth2/token",
        clientId: "app-client",
        redirectUri: REDIRECT_URI,
        storage: shared,
        fetch: fetchImpl,
        now: () => 1_000_000,
      });

    // 1. Initial lacks idToken (JWT accessToken), rotated adds idToken with matching identity.
    const withoutIdToken = {
      accessToken: fakeIdToken({ iss: ISSUER, sub: "alice", ext: { organisation_id: "org-a" } }),
      tokenType: "Bearer",
      expiresAtMs: 1_010_000,
      refreshToken: "rt-1",
      scopes: ["openid", "offline_access"],
    };
    const withIdToken = {
      accessToken: fakeIdToken({ iss: ISSUER, sub: "alice", ext: { organisation_id: "org-a" }, jti: "2" }),
      tokenType: "Bearer",
      expiresAtMs: 2_000_000,
      refreshToken: "rt-2",
      idToken: fakeIdToken({ iss: ISSUER, sub: "alice", organisation_id: "org-a" }),
      scopes: ["openid", "offline_access"],
    };
    const pending1 = deferred<Response>();
    shared.setItem(sessionKey, JSON.stringify(withoutIdToken));
    const tab1 = makeTab(vi.fn().mockImplementation(() => pending1.promise));
    const p1 = tab1.refreshSession();
    shared.setItem(sessionKey, JSON.stringify(withIdToken));
    pending1.resolve(tokenResponse({ error: "invalid_grant" }, 400));
    await expect(p1).resolves.toEqual(withIdToken);
    expect(tab1.getState()).toEqual({ status: SIGN_IN_STATUSES.signedIn, session: withIdToken });

    // 2. Opaque accessTokens with matching non-rotating refresh token and no idToken.
    const opaqueInitial = {
      accessToken: "opaque-1",
      tokenType: "Bearer",
      expiresAtMs: 1_010_000,
      refreshToken: "rt-same",
      scopes: ["offline_access"],
    };
    const opaqueRefreshed = {
      accessToken: "opaque-2",
      tokenType: "Bearer",
      expiresAtMs: 2_000_000,
      refreshToken: "rt-same",
      scopes: ["offline_access"],
    };
    const pending2 = deferred<Response>();
    shared.setItem(sessionKey, JSON.stringify(opaqueInitial));
    const tab2 = makeTab(vi.fn().mockImplementation(() => pending2.promise));
    const p2 = tab2.refreshSession();
    shared.setItem(sessionKey, JSON.stringify(opaqueRefreshed));
    pending2.resolve(tokenResponse({ error: "invalid_grant" }, 400));
    await expect(p2).resolves.toEqual(opaqueRefreshed);

    // 3. Opaque accessTokens with matching idToken.
    const opaqueWithId1 = {
      accessToken: "opaque-a-1",
      tokenType: "Bearer",
      expiresAtMs: 1_010_000,
      refreshToken: "rt-id-1",
      idToken: fakeIdToken({ iss: ISSUER, sub: "alice", sid: "sid-1" }),
      scopes: ["openid", "offline_access"],
    };
    const opaqueWithId2 = {
      accessToken: "opaque-a-2",
      tokenType: "Bearer",
      expiresAtMs: 2_000_000,
      refreshToken: "rt-id-2",
      idToken: fakeIdToken({ iss: ISSUER, sub: "alice", sid: "sid-1" }),
      scopes: ["openid", "offline_access"],
    };
    const pending3 = deferred<Response>();
    shared.setItem(sessionKey, JSON.stringify(opaqueWithId1));
    const tab3 = makeTab(vi.fn().mockImplementation(() => pending3.promise));
    const p3 = tab3.refreshSession();
    shared.setItem(sessionKey, JSON.stringify(opaqueWithId2));
    pending3.resolve(tokenResponse({ error: "invalid_grant" }, 400));
    await expect(p3).resolves.toEqual(opaqueWithId2);
  });

  it("decodes multi-byte UTF-8 JWT claims accurately when matching sessions and session IDs", async () => {
    const base64UrlUtf8 = (text: string) => {
      const bytes = new TextEncoder().encode(text);
      let binary = "";
      for (const byte of bytes) binary += String.fromCharCode(byte);
      return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    };
    const utf8Jwt = (jsonPayload: string) => `${base64UrlUtf8('{"alg":"RS256"}')}.${base64UrlUtf8(jsonPayload)}.sig`;

    // Raw UTF-8 bytes in idToken vs JSON \uXXXX escapes in accessToken must decode to identical Unicode strings.
    const rawUtf8IdToken = utf8Jwt(
      JSON.stringify({
        iss: ISSUER,
        sub: "user-é",
        name: "José Müller — 東京 🚀",
        organisation_id: "org-αβγ",
        sid: "sid-ü",
      }),
    );
    const escapedAccessToken = utf8Jwt(
      `{"iss":"${ISSUER}","sub":"user-\\u00e9","organisation_id":"org-\\u03b1\\u03b2\\u03b3","sid":"sid-\\u00fc"}`,
    );

    const shared = memoryStorage();
    const sessionKey = "custd:sign-in:app-client:session";
    const initial = {
      accessToken: escapedAccessToken,
      tokenType: "Bearer",
      expiresAtMs: 1_010_000,
      refreshToken: "rt-utf8-1",
      idToken: rawUtf8IdToken,
      scopes: ["openid", "profile", "offline_access"],
    };
    const rotated = {
      accessToken: "opaque-utf8-2",
      tokenType: "Bearer",
      expiresAtMs: 2_000_000,
      refreshToken: "rt-utf8-2",
      idToken: rawUtf8IdToken,
      scopes: ["openid", "profile", "offline_access"],
    };
    const pending = deferred<Response>();
    shared.setItem(sessionKey, JSON.stringify(initial));
    const tab = new BrowserSignIn({
      issuer: ISSUER,
      authorizationEndpoint: "https://auth.example.com/oauth2/auth",
      tokenEndpoint: "https://auth.example.com/oauth2/token",
      clientId: "app-client",
      redirectUri: REDIRECT_URI,
      storage: shared,
      fetch: vi.fn().mockImplementation(() => pending.promise),
      now: () => 1_000_000,
    });

    const refreshPromise = tab.refreshSession();
    shared.setItem(sessionKey, JSON.stringify(rotated));
    pending.resolve(tokenResponse({ error: "invalid_grant" }, 400));
    await expect(refreshPromise).resolves.toEqual(rotated);

    // Also verify sessionIdToken preserves a UTF-8 ID token with sid across refresh.
    const refreshedWithoutSid = utf8Jwt(JSON.stringify({ iss: ISSUER, sub: "user-é", name: "José Müller 🚀" }));
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        tokenResponse({
          access_token: "a-1",
          token_type: "bearer",
          expires_in: 60,
          refresh_token: "r-1",
          id_token: rawUtf8IdToken,
        }),
      )
      .mockResolvedValueOnce(
        tokenResponse({
          access_token: "a-2",
          token_type: "bearer",
          expires_in: 60,
          id_token: refreshedWithoutSid,
        }),
      );
    const { signIn } = setup(fetchMock);
    await signIn.completeSignIn(await startAndCallback(signIn));
    await signIn.refreshSession();
    expect(signIn.currentSession()?.idToken).toBe(rawUtf8IdToken);
  });
});

describe("BrowserSignIn multi-tab PKCE pending state", () => {
  it("isolates concurrent sign-in and org-switch PKCE verifiers across tabs in shared localStorage", async () => {
    const shared = enumerableStorage();
    vi.stubGlobal("localStorage", shared);
    try {
      const fetchMock = vi.fn(async (_url: URL | RequestInfo, init?: RequestInit) => {
        const body = new URLSearchParams(String(init?.body ?? ""));
        return tokenResponse({
          access_token: `access-${body.get("code")}`,
          token_type: "Bearer",
          expires_in: 3600,
          refresh_token: `refresh-${body.get("code")}`,
        });
      });
      const makeTab = () =>
        new BrowserSignIn({
          issuer: ISSUER,
          authorizationEndpoint: "https://auth.example.com/oauth2/auth",
          tokenEndpoint: "https://auth.example.com/oauth2/token",
          clientId: "app-client",
          redirectUri: REDIRECT_URI,
          storage: shared,
          fetch: fetchMock,
          now: () => 1_000_000,
        });

      const tab1 = makeTab();
      const tab2 = makeTab();
      const start1 = await tab1.startSignIn({ returnTo: "/tab-1" });
      const start2 = await tab2.startSignIn({ returnTo: "/tab-2", organisationId: "org-beta" });

      const url1 = new URL(start1.authorizationUrl);
      const url2 = new URL(start2.authorizationUrl);
      const state1 = url1.searchParams.get("state") ?? "";
      const state2 = url2.searchParams.get("state") ?? "";
      expect(state1).not.toBe(state2);
      expect(shared.getItem(`custd:sign-in:app-client:pending:${state1}`)).not.toBeNull();
      expect(shared.getItem(`custd:sign-in:app-client:pending:${state2}`)).not.toBeNull();

      // Complete tab 1 first via a fresh instance (simulating redirect page load), then tab 2.
      const tab1Callback = makeTab();
      const result1 = await tab1Callback.restore(`${REDIRECT_URI}?code=code-1&state=${state1}`);
      expect(result1.state.status).toBe(SIGN_IN_STATUSES.signedIn);
      expect(result1.returnTo).toBe("/tab-1");
      expect(shared.getItem(`custd:sign-in:app-client:pending:${state1}`)).toBeNull();
      expect(shared.getItem(`custd:sign-in:app-client:pending:${state2}`)).not.toBeNull();

      const tab2Callback = makeTab();
      const result2 = await tab2Callback.restore(`${REDIRECT_URI}?code=code-2&state=${state2}`);
      expect(result2.state.status).toBe(SIGN_IN_STATUSES.signedIn);
      expect(result2.returnTo).toBe("/tab-2");
      expect(shared.getItem(`custd:sign-in:app-client:pending:${state2}`)).toBeNull();

      // Verify each code exchange sent its own matching PKCE code_verifier.
      const verifier1 = new URLSearchParams(String(fetchMock.mock.calls[0]?.[1]?.body)).get("code_verifier") ?? "";
      const verifier2 = new URLSearchParams(String(fetchMock.mock.calls[1]?.[1]?.body)).get("code_verifier") ?? "";
      expect(await createSignInCodeChallenge(verifier1)).toBe(url1.searchParams.get("code_challenge"));
      expect(await createSignInCodeChallenge(verifier2)).toBe(url2.searchParams.get("code_challenge"));
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("refuses forged state in shared localStorage without deleting another tab's pending sign-in", async () => {
    const shared = enumerableStorage();
    vi.stubGlobal("localStorage", shared);
    try {
      const makeTab = () =>
        new BrowserSignIn({
          issuer: ISSUER,
          authorizationEndpoint: "https://auth.example.com/oauth2/auth",
          tokenEndpoint: "https://auth.example.com/oauth2/token",
          clientId: "app-client",
          redirectUri: REDIRECT_URI,
          storage: shared,
          fetch: vi.fn(),
          now: () => 1_000_000,
        });

      const tab1 = makeTab();
      const tab2 = makeTab();
      const start2 = await tab2.startSignIn({ returnTo: "/tab-2" });
      const state2 = new URL(start2.authorizationUrl).searchParams.get("state") ?? "";

      const result = await tab1.restore(`${REDIRECT_URI}?code=forged&state=unknown-state`);
      expect(result.state.status).toBe(SIGN_IN_STATUSES.error);
      expect(result.state.status === SIGN_IN_STATUSES.error && result.state.error.code).toBe(
        SIGN_IN_ERROR_CODES.stateMismatch,
      );
      expect(shared.getItem(`custd:sign-in:app-client:pending:${state2}`)).not.toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("prunes stale and excess pending PKCE entries and cleans up legacy pending key on signOut", async () => {
    const shared = enumerableStorage();
    let currentTime = 1_000_000;
    const signIn = new BrowserSignIn({
      issuer: ISSUER,
      authorizationEndpoint: "https://auth.example.com/oauth2/auth",
      tokenEndpoint: "https://auth.example.com/oauth2/token",
      clientId: "app-client",
      redirectUri: REDIRECT_URI,
      storage: shared,
      fetch: vi.fn(),
      now: () => currentTime,
    });

    // Legacy single-key entry should still be cleared on signOut.
    shared.setItem(
      "custd:sign-in:app-client:pending",
      JSON.stringify({ state: "legacy", codeVerifier: "legacy-v", returnTo: "/" }),
    );

    const states: string[] = [];
    for (let i = 0; i < 12; i++) {
      currentTime += 1_000;
      const start = await signIn.startSignIn({ returnTo: `/p/${i}` });
      states.push(new URL(start.authorizationUrl).searchParams.get("state") ?? "");
    }

    const pendingKeys = [...shared.items.keys()].filter((k) => k.startsWith("custd:sign-in:app-client:pending:"));
    expect(pendingKeys.length).toBeLessThanOrEqual(8);
    expect(shared.getItem(`custd:sign-in:app-client:pending:${states[0]}`)).toBeNull();
    expect(shared.getItem(`custd:sign-in:app-client:pending:${states[states.length - 1]}`)).not.toBeNull();

    // Advance past TTL: stale entries are pruned on next startSignIn.
    currentTime += 31 * 60 * 1000;
    const freshStart = await signIn.startSignIn({ returnTo: "/fresh" });
    const freshState = new URL(freshStart.authorizationUrl).searchParams.get("state") ?? "";
    const afterTtlKeys = [...shared.items.keys()].filter((k) => k.startsWith("custd:sign-in:app-client:pending:"));
    expect(afterTtlKeys).toEqual([`custd:sign-in:app-client:pending:${freshState}`]);

    signIn.signOut();
    expect(shared.items.size).toBe(0);
  });
});

type TabOptions = { storage: SignInStorage; fetch?: BrowserSignInConfig["fetch"]; now?: () => number };

function openTab({ storage, fetch: fetchImpl = vi.fn(), now = () => 1_000_000 }: TabOptions): BrowserSignIn {
  return new BrowserSignIn({
    issuer: ISSUER,
    authorizationEndpoint: "https://auth.example.com/oauth2/auth",
    tokenEndpoint: "https://auth.example.com/oauth2/token",
    clientId: "app-client",
    redirectUri: REDIRECT_URI,
    storage,
    fetch: fetchImpl,
    now,
  });
}

const SESSION_KEY = "custd:sign-in:app-client:session";

function storedSession(refreshToken: string, expiresAtMs: number): string {
  return JSON.stringify({
    accessToken: `access-${refreshToken}`,
    tokenType: "Bearer",
    expiresAtMs,
    scopes: ["openid"],
    refreshToken,
  });
}

describe("BrowserSignIn stray callbacks", () => {
  const signedInFetch = () =>
    vi.fn(async () => tokenResponse({ access_token: "access-1", token_type: "Bearer", expires_in: 3600 }));

  it.each([
    ["browser storage", enumerableStorage],
    ["storage without key listing", memoryStorage],
  ])("keeps the session when a finished callback loads again beside an abandoned sign-in (%s)", async (_name, make) => {
    const storage = make();
    const fetchMock = signedInFetch();
    const tab = openTab({ storage, fetch: fetchMock });
    await tab.startSignIn({ returnTo: "/abandoned" });
    const callback = await startAndCallback(tab);
    await tab.restore(callback);

    const reloaded = openTab({ storage, fetch: fetchMock });
    const result = await reloaded.restore(callback);

    expect(result.state.status).toBe(SIGN_IN_STATUSES.signedIn);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([["code=forged&state=unknown"], ["code=forged"], ["error=access_denied&state=unknown"]])(
    "ignores a forged callback (%s) while signed in, and the sign-in in progress still completes",
    async (query) => {
      const storage = memoryStorage();
      storage.setItem(SESSION_KEY, storedSession("r0", 9_000_000));
      const fetchMock = signedInFetch();
      const tab = openTab({ storage, fetch: fetchMock });
      const callback = await startAndCallback(tab);

      const result = await tab.restore(`${REDIRECT_URI}?${query}`);

      expect(result.state).toMatchObject({ status: SIGN_IN_STATUSES.signedIn, session: { refreshToken: "r0" } });
      expect(fetchMock).not.toHaveBeenCalled();
      expect((await tab.restore(callback)).returnTo).toBe("/items");
      expect(fetchMock).toHaveBeenCalledTimes(1);
    },
  );

  it("still refuses a forged callback when the stored session can no longer be used", async () => {
    const storage = memoryStorage();
    storage.setItem(SESSION_KEY, storedSession("", 1));
    const tab = openTab({ storage });
    await tab.startSignIn();

    const { state } = await tab.restore(`${REDIRECT_URI}?code=forged&state=unknown`);

    expect(state).toMatchObject({ error: { code: SIGN_IN_ERROR_CODES.stateMismatch } });
  });
});

describe("BrowserSignIn storage without key listing", () => {
  it("limits abandoned sign-ins from earlier pages and clears them on sign-out", async () => {
    const storage = memoryStorage();
    const pendingCount = () => [...storage.items.keys()].filter((key) => key.includes(":pending:")).length;
    for (let page = 0; page < 50; page++) await openTab({ storage }).startSignIn();
    expect(pendingCount()).toBeLessThanOrEqual(8);

    openTab({ storage }).signOut();
    expect(storage.items.size).toBe(0);
  });
});

describe("BrowserSignIn returnTo", () => {
  it.each([
    ["/items?tab=2#top", "/items?tab=2#top"],
    ["https://app.example.com/items", "/items"],
    ["//evil.example", "/"],
    ["/\\evil.example", "/"],
    ["/\t/evil.example", "/"],
    ["\\\\evil.example", "/"],
    ["https://evil.example/items", "/"],
    ["https://app.example.com//evil.example", "/"],
    ["https://user:pass@app.example.com/items", "/"],
    ["/.//evil.example", "/"],
    ["javascript:alert(1)", "/"],
    ["blob:https://app.example.com/id", "/"],
    ["https://[bad", "/"],
  ])("turns %j into %j", async (returnTo, want) => {
    const tab = openTab({
      storage: memoryStorage(),
      fetch: async () => tokenResponse({ access_token: "a", token_type: "Bearer", expires_in: 3600 }),
    });
    const start = await tab.startSignIn({ returnTo });
    const state = new URL(start.authorizationUrl).searchParams.get("state");
    const completion = await tab.completeSignIn(`${REDIRECT_URI}?code=c&state=${state}`);
    expect(completion.returnTo).toBe(want);
  });
});

describe("BrowserSignIn refresh in two tabs", () => {
  /** Web Locks for one origin: one holder at a time. */
  function fakeLocks() {
    let tail: Promise<unknown> = Promise.resolve();
    return {
      request: (_name: string, _options: unknown, run: () => Promise<unknown>) => {
        const turn = tail.then(run);
        tail = turn.catch(() => undefined);
        return turn;
      },
    };
  }

  /** Answers each refresh token once; a second use ends the family, and the loser hears first. */
  function rotatingEndpoint() {
    const used = new Set<string>();
    return vi.fn(async (_url: URL | RequestInfo, init?: RequestInit) => {
      const token = new URLSearchParams(String(init?.body)).get("refresh_token") ?? "";
      if (used.has(token)) return tokenResponse({ error: "invalid_grant" }, 400);
      used.add(token);
      await new Promise((resolve) => setTimeout(resolve, 5));
      return tokenResponse({
        access_token: "access-new",
        token_type: "Bearer",
        expires_in: 3600,
        refresh_token: `${token}-next`,
      });
    });
  }

  function twoTabs(navigatorStub: unknown, fetchMock: BrowserSignInConfig["fetch"]) {
    const shared = memoryStorage();
    vi.stubGlobal("localStorage", shared);
    vi.stubGlobal("navigator", navigatorStub);
    shared.setItem(SESSION_KEY, storedSession("r0", 1));
    return [openTab({ storage: shared, fetch: fetchMock }), openTab({ storage: shared, fetch: fetchMock })];
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends one refresh and signs both tabs in with its result", async () => {
    const fetchMock = rotatingEndpoint();
    const [first, second] = twoTabs({ locks: fakeLocks() }, fetchMock);

    const states = (await Promise.all([first.restore(), second.restore()])).map(({ state }) => state);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    for (const state of states) {
      expect(state).toMatchObject({ status: SIGN_IN_STATUSES.signedIn, session: { refreshToken: "r0-next" } });
    }
  });

  it("does not refresh for a tab whose session ended while it waited", async () => {
    const fetchMock = rotatingEndpoint();
    const locks = {
      request: (_name: string, _options: unknown, run: () => Promise<unknown>) => {
        localStorage.removeItem(SESSION_KEY);
        return run();
      },
    };
    const [tab] = twoTabs({ locks }, fetchMock);

    await expect(tab.refreshSession()).rejects.toMatchObject({ code: SIGN_IN_ERROR_CODES.sessionChanged });
    expect(tab.getState().status).toBe(SIGN_IN_STATUSES.signedOut);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refreshes without a lock when the browser has none", async () => {
    const fetchMock = rotatingEndpoint();
    const [tab] = twoTabs({}, fetchMock);

    expect((await tab.refreshSession()).refreshToken).toBe("r0-next");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("stops waiting for a tab that never lets go of the lock", async () => {
    const fetchMock = rotatingEndpoint();
    const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(AbortSignal.abort());
    const locks = {
      request: vi.fn(async (_name: string, { signal }: { signal: AbortSignal }) => signal.throwIfAborted()),
    };
    const [tab] = twoTabs({ locks }, fetchMock);

    expect((await tab.refreshSession()).refreshToken).toBe("r0-next");
    expect(locks.request).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    timeout.mockRestore();
  });

  it("does not repeat a refresh that failed while it held the lock", async () => {
    const fetchMock = vi.fn(async () => tokenResponse({}, 503));
    const [tab] = twoTabs({ locks: fakeLocks() }, fetchMock);

    await expect(tab.refreshSession()).rejects.toMatchObject({ status: 503 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
