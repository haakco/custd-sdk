// An in-memory Custd for app tests: the hosted app discovery file and a PKCE sign-in. It answers
// at the wire level (`handle`, for a browser route interceptor) and as a `fetch` (for the SDK's own
// clients), and records every request, tracked event and captured error.

import type { BrowserSignIn, SignInSession, SignInStorage } from "../browser-sign-in.js";
import type { BrowserTracker } from "../browser-tracker.js";
import type { CaptureExceptionRequest } from "../error-capture.js";
import {
  HOSTED_APP_CAPABILITIES,
  HOSTED_APP_DISCOVERY_PATH,
  type HostedAppCapability,
  type HostedAppDiscovery,
  type HostedAppErrorCapture,
  type HostedAppOptions,
} from "../hosted-app.js";
import { FakeCustdProblem } from "./fake-results.js";

export const FAKE_CUSTD_ORIGIN = "https://app.custd.test";
export const FAKE_CUSTD_SITE_KEY = "site_pk_fake";
export const FAKE_CUSTD_API_PATH = "/__custd";
export const FAKE_CUSTD_AUTH_PATH = "/__auth";

/** A request as a browser route interceptor sees it. Header names may use any case. */
export type FakeCustdRequest = { method: string; url: string; headers: Record<string, string>; body: string | null };

export type FakeCustdResponse = { status: number; headers: Record<string, string>; body?: string };

/** One answered request, with lowercase header names and the parsed JSON body when there is one. */
export type FakeCustdRecordedRequest = FakeCustdRequest & { path: string; json?: unknown };

/** One event the hosted app's tracker was handed. */
export type FakeTrackedEvent = { eventTypeSlug: string; payload?: Record<string, unknown> };

/** One error the hosted app's error capture was handed; the error itself is reduced to its type, as Custd would. */
export type FakeCapturedError = {
  exceptionType: string;
  mode?: CaptureExceptionRequest["mode"];
  correlationId?: string;
};

export type FakeCustdOptions = {
  /** The app's origin; the API is served under `/__custd` on it. Defaults to `https://app.custd.test`. */
  origin?: string;
  siteKey?: string;
  /** The sign-in public client's id. */
  clientId?: string;
  /** Defaults to every capability: tracking and error capture are recorded, never sent. */
  capabilities?: HostedAppCapability[];
};

const json = (status: number, body: unknown, headers: Record<string, string> = {}): FakeCustdResponse => ({
  status,
  headers: { "content-type": "application/json", ...headers },
  body: JSON.stringify(body),
});

function lowercaseHeaders(headers: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(headers).map(([name, value]) => [name.toLowerCase(), value]));
}

function parseJson(body: string | null): unknown {
  if (!body) return undefined;
  try {
    return JSON.parse(body);
  } catch {
    return undefined;
  }
}

/** Sign-in storage held in memory, for tests that have no `sessionStorage`. */
export function memorySignInStorage(): SignInStorage {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value);
    },
    removeItem: (key) => {
      items.delete(key);
    },
  };
}

/** Signs `user` in through the real PKCE flow of `signIn`, against the fake's authorize and token endpoints. */
export async function signInWithFake(fake: FakeCustd, signIn: BrowserSignIn, user?: string): Promise<SignInSession> {
  const start = await signIn.startSignIn();
  const completion = await signIn.completeSignIn(fake.authorize(start.authorizationUrl, user));
  return completion.session;
}

export class FakeCustd {
  readonly origin: string;
  readonly apiBaseUrl: string;
  readonly siteKey: string;
  /** Every request the fake answered, oldest first. */
  readonly requests: FakeCustdRecordedRequest[] = [];
  /** Every event the hosted app tracked, oldest first. Page views appear as `page-view`. */
  readonly trackedEvents: FakeTrackedEvent[] = [];
  /** Every error the hosted app captured, oldest first. */
  readonly capturedErrors: FakeCapturedError[] = [];
  private readonly clientId: string;
  private readonly capabilities: HostedAppCapability[];
  private readonly codes = new Map<string, string>();
  private sequence = 0;
  private userCount = 0;

  constructor(options: FakeCustdOptions = {}) {
    this.origin = (options.origin ?? FAKE_CUSTD_ORIGIN).replace(/\/+$/, "");
    this.apiBaseUrl = `${this.origin}${FAKE_CUSTD_API_PATH}`;
    this.siteKey = options.siteKey ?? FAKE_CUSTD_SITE_KEY;
    this.clientId = options.clientId ?? "custd-fake-app";
    this.capabilities = options.capabilities ?? Object.values(HOSTED_APP_CAPABILITIES);
  }

  discovery(): HostedAppDiscovery {
    return {
      apiBaseUrl: this.apiBaseUrl,
      host: new URL(this.origin).host,
      siteUuid: "00000000-0000-4000-8000-000000000001",
      browserKey: this.siteKey,
      environment: "test",
      capabilities: [...this.capabilities],
      identityMode: "cookieless",
      allowedOrigins: [this.origin],
      pageViewSchemaVersion: "1.0.0",
      signIn: {
        issuer: this.origin,
        authorizationEndpoint: `${this.origin}${FAKE_CUSTD_AUTH_PATH}/authorize`,
        tokenEndpoint: `${this.origin}${FAKE_CUSTD_AUTH_PATH}/token`,
        clientId: this.clientId,
        audience: "custd-fake-app",
        redirectUri: `${this.origin}/auth/callback`,
      },
    };
  }

  /** Options for `startHostedApp` (or `CustdHostedAppProvider`) that reach this fake. */
  hostedAppOptions(): HostedAppOptions {
    return {
      discoveryUrl: `${this.origin}${HOSTED_APP_DISCOVERY_PATH}`,
      fetch: this.fetch,
      signInStorage: memorySignInStorage(),
      createTracker: () => this.recordingTracker(),
      startErrorCapture: () => ({ client: this.recordingErrorCapture(), uninstall: () => {} }),
    };
  }

  // The tracker and error capture record what the app hands them and touch no page globals.
  private recordingTracker(): BrowserTracker {
    const record = async (eventTypeSlug: string, payload?: Record<string, unknown>) => {
      this.trackedEvents.push(payload === undefined ? { eventTypeSlug } : { eventTypeSlug, payload });
    };
    return {
      track: record,
      trackPageView: () => record("page-view"),
      installSpaTracking: () => {},
      setConsent: () => {},
      flush: async () => {},
      close: () => {},
    };
  }

  private recordingErrorCapture(): HostedAppErrorCapture {
    return {
      captureException: async (request) => {
        const exceptionType = request.error instanceof Error ? request.error.name : "Error";
        this.capturedErrors.push({
          exceptionType,
          ...(request.mode ? { mode: request.mode } : {}),
          ...(request.correlationId ? { correlationId: request.correlationId } : {}),
        });
        return { outcome: "accepted" };
      },
    };
  }

  /** Approves a sign-in as `user` (a new user when absent) and returns the redirect back to the app. */
  authorize(authorizationUrl: string, user?: string): string {
    const url = new URL(authorizationUrl);
    const code = this.token();
    this.userCount += 1;
    this.codes.set(code, user ?? `user-${this.userCount}`);
    const back = new URL(url.searchParams.get("redirect_uri") ?? `${this.origin}/auth/callback`);
    back.searchParams.set("code", code);
    back.searchParams.set("state", url.searchParams.get("state") ?? "");
    return back.toString();
  }

  /** The fake as a `fetch`, for the SDK's clients. */
  readonly fetch: typeof fetch = async (input, init) => {
    const request = new Request(input, init);
    const headers: Record<string, string> = {};
    request.headers.forEach((value, name) => {
      headers[name] = value;
    });
    const text = request.method === "GET" || request.method === "HEAD" ? "" : await request.text();
    const answer = this.handle({ method: request.method, url: request.url, headers, body: text === "" ? null : text });
    return new Response(answer.body ?? null, { status: answer.status, headers: answer.headers });
  };

  /** Answers one request, as a browser route interceptor hands it over. */
  handle(raw: FakeCustdRequest): FakeCustdResponse {
    const url = new URL(raw.url);
    const request: FakeCustdRecordedRequest = {
      ...raw,
      headers: lowercaseHeaders(raw.headers),
      path: url.pathname.startsWith(FAKE_CUSTD_API_PATH)
        ? url.pathname.slice(FAKE_CUSTD_API_PATH.length)
        : url.pathname,
      json: parseJson(raw.body),
    };
    this.requests.push(request);
    try {
      if (url.pathname === HOSTED_APP_DISCOVERY_PATH) return json(200, this.discovery());
      if (url.pathname.startsWith(FAKE_CUSTD_AUTH_PATH)) return this.auth(request, url);
      return json(404, { code: "not_found" });
    } catch (error) {
      if (!(error instanceof FakeCustdProblem)) throw error;
      return json(error.status, { status: error.status, code: error.code, title: error.code });
    }
  }

  private auth(request: FakeCustdRecordedRequest, url: URL): FakeCustdResponse {
    if (url.pathname.endsWith("/authorize")) {
      return { status: 302, headers: { location: this.authorize(url.toString()) } };
    }
    const form = new URLSearchParams(request.body ?? "");
    const code = form.get("code") ?? "";
    const user = this.codes.get(code) ?? form.get("refresh_token")?.replace(/^refresh-/, "");
    this.codes.delete(code);
    if (!user) return json(400, { error: "invalid_grant" });
    return json(200, {
      access_token: user,
      token_type: "Bearer",
      expires_in: 3600,
      refresh_token: `refresh-${user}`,
      scope: "openid profile offline_access",
    });
  }

  private token(): string {
    this.sequence += 1;
    return `fake${this.sequence}`.padStart(43, "A");
  }
}
