import { describe, expect, it, vi } from "vitest";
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
});
