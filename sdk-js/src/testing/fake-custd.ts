// An in-memory Custd for app tests: hosted app discovery + PKCE sign-in, plus server-side
// app APIs (real RS256 JWKS + token minting, authority checks, files, notifications,
// realtime live updates, audit, and usage). Answers at the wire level (`handle`) and as
// a `fetch` (for the SDK's own clients), recording every request, tracked event, captured
// error, notification, realtime batch, audit event, and usage fact.

import { createHash, generateKeyPairSync, type KeyObject, sign as signBytes } from "node:crypto";
import type { AppRealtimeChange, AppRealtimeStatus } from "../admin-app-realtime.js";
import type {
  AppAuditEvent,
  AppPrincipalAuthorityDecision,
  AppPrincipalAuthorityRequest,
  AppUsageFact,
  OrgMember,
} from "../admin-auth-project-calls.js";
import type { AppFileRecord } from "../app-files-calls.js";
import type { SendAppNotificationRequest } from "../app-notifications.js";
import { applicationAudienceGroup } from "../application-token-verifier.js";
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
import { FakeSteps2To6Router } from "./fake-custd-steps-2-to-6.js";
import { FakeCustdProblem } from "./fake-results.js";

export const FAKE_CUSTD_ORIGIN = "https://app.custd.test";
export const FAKE_CUSTD_SITE_KEY = "site_pk_fake";
export const FAKE_CUSTD_API_PATH = "/__custd";
export const FAKE_CUSTD_AUTH_PATH = "/__auth";
export const FAKE_CUSTD_DEFAULT_ENVIRONMENT_ID = "01a104c3-fd1a-7f1e-8cf4-442b200c62dc";
export const FAKE_CUSTD_DEFAULT_AUDIENCE = "custd-fake-app";
export const FAKE_CUSTD_UNSUPPORTED_ROUTE_CODE = "unsupported_fake_route";

/** A request as a browser route interceptor sees it. Header names may use any case. */
export type FakeCustdRequest = {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: string | null;
  bodyBytes?: Uint8Array;
};

export type FakeCustdResponse = {
  status: number;
  headers: Record<string, string>;
  body?: string;
  bodyBytes?: Uint8Array;
};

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

/** Principal description used by `FakeCustd.mintToken`. */
export type FakePrincipal = {
  subject?: string;
  environmentId?: string;
  organisationId?: string;
  audience?: string;
  role?: string;
  roles?: string[];
  permissions?: string[];
  acr?: string;
  amr?: string[];
  authTimeUnix?: number;
  groups?: string[];
  issuedAtUnix?: number;
  expiresInSeconds?: number;
};

export type FakeStoredFile = {
  record: AppFileRecord;
  content: Uint8Array;
  idempotencyKey?: string;
};

export type FakeSentNotification = {
  appSlug: string;
  sourceKey: string;
  messageUuid: string;
  deliveryUuid: string;
  channel: string;
  templateKey: string;
  templateVersion: number;
  recipientEmail?: string;
  recipientPhone?: string;
  variables?: Record<string, unknown>;
  state: string;
  scheduledAt?: string;
  cancelledAt?: string;
  createdAt: string;
  updatedAt: string;
};

export type FakePublishedRealtimeBatch = {
  appSlug: string;
  changes: AppRealtimeChange[];
  publishedAt: string;
};

export type FakeIssuedRealtimeGrant = {
  appSlug: string;
  channels: string[];
  token: string;
  expiresAt: string;
};

export type FakeRecordedAuditEvent = {
  scope: string;
  event: AppAuditEvent;
};

export type FakeRecordedUsageFact = {
  scope: string;
  fact: AppUsageFact;
};

export type FakeCustdOptions = {
  /** The app's origin; the API is served under `/__custd` on it. Defaults to `https://app.custd.test`. */
  origin?: string;
  siteKey?: string;
  /** The sign-in public client's id. */
  clientId?: string;
  /** Custd environment ID served by server-side fake routes. */
  environmentId?: string;
  /** Application access-token carrier audience. Defaults to `custd-fake-app`. */
  audience?: string;
  companyId?: string;
  projectId?: string;
  keyId?: string;
  /** Clock returning epoch milliseconds; defaults to `Date.now`. */
  now?: () => number;
  /** Defaults to every capability: tracking and error capture are recorded, never sent. */
  capabilities?: HostedAppCapability[];
};

const json = (status: number, body: unknown, headers: Record<string, string> = {}): FakeCustdResponse => ({
  status,
  headers: { "content-type": "application/json", ...headers },
  body: JSON.stringify(body),
});

const problem = (status: number, code: string, detail: string, method: string, path: string): FakeCustdResponse => ({
  status,
  headers: { "content-type": "application/problem+json" },
  body: JSON.stringify({
    type: `https://custd.com/problems/${code}`,
    title: code === FAKE_CUSTD_UNSUPPORTED_ROUTE_CODE ? "Unsupported fake Custd route" : code,
    status,
    code,
    detail,
    method,
    path,
  }),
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

const SERVER_CREDENTIAL_ROUTES = ["/api/v1/admin/", "/v1/notifications/", "/api/v1/processing/"];

/** Real Custd refuses an app user's own token on these routes; only the app server's credential may call them. */
function refusesApplicationUser(path: string, headers: Record<string, string>): boolean {
  if (!SERVER_CREDENTIAL_ROUTES.some((prefix) => path.startsWith(prefix))) return false;
  const payload = /^Bearer [^.]+\.([^.]+)\.[^.]+$/i.exec(headers.authorization ?? "")?.[1];
  if (!payload) return false;
  try {
    const claims = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/"))) as {
      ext?: { principal_kind?: unknown };
    };
    return claims.ext?.principal_kind === "application";
  } catch {
    return false;
  }
}

function toBase64Url(data: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < data.byteLength; i++) {
    binary += String.fromCharCode(data[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function splitPath(raw: string): string[] {
  const trimmed = raw.replace(/^\/+|\/+$/g, "");
  return trimmed === "" ? [] : trimmed.split("/").map((part) => decodeURIComponent(part));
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

/** The header as Custd's files API writes it (RFC 6266): plain, quoted, or percent-encoded UTF-8. */
function contentDisposition(disposition: string, filename: string): string {
  if (/[^\t -~]/.test(filename)) {
    const encoded = Array.from(new TextEncoder().encode(filename), (byte) => {
      const char = String.fromCharCode(byte);
      return /[\w!#$&+.^`{|}~-]/.test(char) ? char : `%${byte.toString(16).toUpperCase().padStart(2, "0")}`;
    });
    return `${disposition}; filename*=utf-8''${encoded.join("")}`;
  }
  const isToken = /^[\w!#$%&'*+.^`{|}~-]+$/.test(filename);
  return `${disposition}; filename=${isToken ? filename : `"${filename.replace(/["\\]/g, "\\$&")}"`}`;
}

/** Signs `user` in through the real PKCE flow of `signIn`, against the fake's authorize and token endpoints. */
export async function signInWithFake(fake: FakeCustd, signIn: BrowserSignIn, user?: string): Promise<SignInSession> {
  const start = await signIn.startSignIn();
  const completion = await signIn.completeSignIn(fake.authorize(start.authorizationUrl, user));
  return completion.session;
}

type StoredDownloadGrant = {
  orgId: string;
  fileId: string;
  disposition: string;
  expiresAt: string;
};

export class FakeCustd {
  readonly origin: string;
  readonly apiBaseUrl: string;
  readonly siteKey: string;
  readonly environmentId: string;
  readonly audience: string;
  /** Every request the fake answered, oldest first. */
  readonly requests: FakeCustdRecordedRequest[] = [];
  /** Every event the hosted app tracked, oldest first. Page views appear as `page-view`. */
  readonly trackedEvents: FakeTrackedEvent[] = [];
  /** Every error the hosted app captured, oldest first. */
  readonly capturedErrors: FakeCapturedError[] = [];
  /** Every notification sent through the app notifications API, oldest first. */
  readonly sentNotifications: FakeSentNotification[] = [];
  /** Every realtime change batch published, oldest first. */
  readonly publishedChanges: FakePublishedRealtimeBatch[] = [];
  /** Every realtime listen-only grant issued, oldest first. */
  readonly realtimeGrants: FakeIssuedRealtimeGrant[] = [];
  /** Every app audit event recorded, oldest first. */
  readonly auditEvents: FakeRecordedAuditEvent[] = [];
  /** Every app usage fact recorded, oldest first. */
  readonly usageFacts: FakeRecordedUsageFact[] = [];

  private readonly clientId: string;
  private readonly companyId: string;
  private readonly projectId: string;
  private readonly keyId: string;
  private readonly now: () => number;
  private readonly capabilities: HostedAppCapability[];
  private readonly codes = new Map<string, string>();
  private keyPair: { publicKey: KeyObject; privateKey: KeyObject; jwk: Record<string, unknown> } | null = null;
  private sequence = 0;
  private userCount = 0;

  private readonly revokedTokens = new Map<string, string>();
  private readonly tokenPrincipals = new Map<string, { orgId: string; principalId: string }>();
  private readonly principalAuthority = new Map<string, AppPrincipalAuthorityDecision>();
  private readonly filesByOrg = new Map<string, Map<string, FakeStoredFile>>();
  private readonly filesByIdempotency = new Map<string, Map<string, string>>();
  private readonly downloadGrants = new Map<string, StoredDownloadGrant>();
  private readonly notificationsByKey = new Map<string, FakeSentNotification>();
  private readonly realtimeLastPublish = new Map<string, string>();
  private readonly realtimeAccepted = new Map<string, number>();
  private readonly auditSeen = new Set<string>();
  private readonly usageSeen = new Set<string>();
  private readonly steps2To6: FakeSteps2To6Router;

  constructor(options: FakeCustdOptions = {}) {
    this.origin = (options.origin ?? FAKE_CUSTD_ORIGIN).replace(/\/+$/, "");
    this.apiBaseUrl = `${this.origin}${FAKE_CUSTD_API_PATH}`;
    this.siteKey = options.siteKey ?? FAKE_CUSTD_SITE_KEY;
    this.clientId = options.clientId ?? FAKE_CUSTD_DEFAULT_AUDIENCE;
    this.environmentId = options.environmentId ?? FAKE_CUSTD_DEFAULT_ENVIRONMENT_ID;
    this.audience = options.audience ?? FAKE_CUSTD_DEFAULT_AUDIENCE;
    this.companyId = options.companyId ?? "01950000-0000-7000-8000-000000000010";
    this.projectId = options.projectId ?? "01950000-0000-7000-8000-000000000020";
    this.keyId = options.keyId ?? "fake-custd-key-1";
    this.now = options.now ?? Date.now;
    this.capabilities = options.capabilities ?? Object.values(HOSTED_APP_CAPABILITIES);
    this.steps2To6 = new FakeSteps2To6Router(this.now, () => this.auditEvents);
  }

  /** Seeds an organisation member for Steps 2–6 team tests. */
  addOrgMember(orgId: string, member: OrgMember): void {
    this.steps2To6.addOrgMember(orgId, member);
  }

  /**
   * Puts a durable job in a status that only Custd's runner sets, such as `needs_attention`, so a
   * test can retry it.
   */
  setJobStatus(jobId: string, status: string): void {
    this.steps2To6.setJobStatus(jobId, status);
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
        audience: this.audience,
        redirectUri: `${this.origin}/auth/callback`,
      },
    };
  }

  /** Options for `startHostedApp` (or `CustdHostedAppProvider`) that reach this fake. */
  hostedAppOptions(): HostedAppOptions {
    return {
      discoveryUrl: `${this.origin}${HOSTED_APP_DISCOVERY_PATH}`,
      fetch: this.fetch,
      webSocket: null,
      signInStorage: memorySignInStorage(),
      createTracker: () => this.recordingTracker(),
      startErrorCapture: () => ({ client: this.recordingErrorCapture(), uninstall: () => {} }),
    };
  }

  /** Returns the published JWKS document containing the fake's ephemeral RS256 public key. */
  jwks(): { keys: Array<Record<string, unknown>> } {
    const { jwk } = this.ensureKeyPair();
    return { keys: [{ ...jwk }] };
  }

  /**
   * Signs a real RS256 application access token with FakeCustd's ephemeral keypair
   * so `ApplicationTokenVerifier` verifies it offline, and registers the principal
   * as authorized unless explicitly overridden.
   */
  mintToken(principal: FakePrincipal = {}): string {
    const { privateKey } = this.ensureKeyPair();
    const issuedAt = principal.issuedAtUnix ?? Math.floor(this.now() / 1000);
    const expiresIn = principal.expiresInSeconds ?? 270;
    const envId = (principal.environmentId ?? this.environmentId).trim();
    const audience = (principal.audience ?? this.audience).trim();
    const subject = (principal.subject ?? this.nextUuid("0190f1a2-0000-7000-8000")).trim();
    const orgId = (principal.organisationId ?? "01950000-0000-7000-8000-000000000001").trim();

    let roles = principal.roles ? [...principal.roles] : [];
    const role = principal.role ?? roles[0] ?? "";
    if (roles.length === 0 && role) {
      roles = [role];
    }
    const groups =
      principal.groups && principal.groups.length > 0
        ? [...principal.groups]
        : [applicationAudienceGroup(envId, audience)];

    const ext: Record<string, unknown> = {
      project_id: this.projectId,
      environment_id: envId,
      identity_pool_id: "fake-pool",
      organisation_id: orgId,
      principal_kind: "application",
      application_principal_id: subject,
      provider_issuer: "fake-directory",
      provider_subject: `fake-kratos-${subject}`,
      application_role: role,
      application_roles: roles,
      permissions: principal.permissions ? [...principal.permissions] : [],
      groups,
      audience: [audience],
      scope: ["openid"],
      token_purpose: "application_access",
    };
    const claims: Record<string, unknown> = {
      iss: this.origin,
      sub: subject,
      aud: [audience],
      exp: issuedAt + expiresIn,
      iat: issuedAt,
      nbf: issuedAt,
      client_id: `custd-app-${envId}-${audience}`,
      ext,
    };
    if (principal.acr) {
      claims.acr = principal.acr;
      ext.acr = principal.acr;
    }
    if (principal.amr && principal.amr.length > 0) {
      claims.amr = [...principal.amr];
      ext.amr = [...principal.amr];
    }
    if (principal.authTimeUnix !== undefined) {
      claims.auth_time = principal.authTimeUnix;
      ext.auth_time = principal.authTimeUnix;
    }

    const header = { alg: "RS256", kid: this.keyId, typ: "JWT" };
    const enc = new TextEncoder();
    const signingInput = `${toBase64Url(enc.encode(JSON.stringify(header)))}.${toBase64Url(enc.encode(JSON.stringify(claims)))}`;
    const sig = signBytes("RSA-SHA256", enc.encode(signingInput), privateKey);
    const token = `${signingInput}.${toBase64Url(sig)}`;

    this.tokenPrincipals.set(token, { orgId, principalId: subject });
    const authorityKey = `${orgId}:${subject}`;
    if (!this.principalAuthority.has(authorityKey)) {
      this.principalAuthority.set(authorityKey, { authorized: true, reason: "authorized" });
    }
    return token;
  }

  /** Configures the authority decision for an `(organisationId, principalId)` pair. */
  setPrincipalAuthority(orgId: string, principalId: string, decision: AppPrincipalAuthorityDecision): void {
    this.principalAuthority.set(`${orgId}:${principalId}`, decision);
  }

  /** Marks a principal unauthorized with the given reason. */
  revokePrincipal(
    orgId: string,
    principalId: string,
    reason: AppPrincipalAuthorityDecision["reason"] = "suspended",
  ): void {
    this.setPrincipalAuthority(orgId, principalId, { authorized: false, reason });
  }

  /** Marks a specific access token denied by `/oauth/authority-check`. */
  revokeToken(token: string, reason = "authority_withdrawn"): void {
    this.revokedTokens.set(token, reason);
  }

  /** Returns the stored bytes for an organisation's file, if present. */
  fileContent(orgId: string, fileId: string): Uint8Array | undefined {
    const stored = this.filesByOrg.get(orgId)?.get(fileId);
    return stored ? new Uint8Array(stored.content) : undefined;
  }

  private ensureKeyPair(): { publicKey: KeyObject; privateKey: KeyObject; jwk: Record<string, unknown> } {
    if (!this.keyPair) {
      const { publicKey, privateKey } = generateKeyPairSync("rsa", {
        modulusLength: 2048,
        publicExponent: 0x10001,
      });
      const exported = publicKey.export({ format: "jwk" });
      this.keyPair = {
        publicKey,
        privateKey,
        jwk: {
          kty: exported.kty,
          kid: this.keyId,
          use: "sig",
          alg: "RS256",
          n: exported.n,
          e: exported.e,
        },
      };
    }
    return this.keyPair;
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
    let bodyBytes: Uint8Array | undefined;
    let body: string | null = null;
    if (request.method !== "GET" && request.method !== "HEAD") {
      const buf = new Uint8Array(await request.arrayBuffer());
      if (buf.byteLength > 0) {
        bodyBytes = buf;
        body = new TextDecoder().decode(buf);
      }
    }
    const answer = this.handle({ method: request.method, url: request.url, headers, body, bodyBytes });
    if (answer.bodyBytes !== undefined) {
      const copy = new Uint8Array(answer.bodyBytes.byteLength);
      copy.set(answer.bodyBytes);
      return new Response(copy, { status: answer.status, headers: answer.headers });
    }
    return new Response(answer.body ?? null, { status: answer.status, headers: answer.headers });
  };

  /** Answers one request, as a browser route interceptor hands it over. */
  handle(raw: FakeCustdRequest): FakeCustdResponse {
    const url = new URL(raw.url);
    const path = url.pathname.startsWith(FAKE_CUSTD_API_PATH)
      ? url.pathname.slice(FAKE_CUSTD_API_PATH.length)
      : url.pathname;
    const request: FakeCustdRecordedRequest = {
      ...raw,
      headers: lowercaseHeaders(raw.headers),
      path,
      json: parseJson(raw.body),
    };
    this.requests.push(request);
    try {
      if (url.pathname === HOSTED_APP_DISCOVERY_PATH) return json(200, this.discovery());
      if (url.pathname.startsWith(FAKE_CUSTD_AUTH_PATH)) return this.auth(request, url);
      return this.dispatchAppRoute(request, url);
    } catch (error) {
      if (!(error instanceof FakeCustdProblem)) throw error;
      return json(error.status, { status: error.status, code: error.code, title: error.code });
    }
  }

  private dispatchAppRoute(request: FakeCustdRecordedRequest, url: URL): FakeCustdResponse {
    const { method, path } = request;
    if (refusesApplicationUser(path, request.headers)) {
      return problem(401, "unauthorized", "caller token is invalid or withdrawn", method, path);
    }
    if (method === "GET" && path === "/.well-known/jwks.json") {
      return json(200, this.jwks());
    }
    if (method === "POST" && path === "/oauth/token") {
      return json(200, {
        access_token: "fake-app-server-token",
        token_type: "Bearer",
        expires_in: 3600,
      });
    }
    if (method === "POST" && path === "/oauth/authority-check") {
      return this.handleOAuthAuthorityCheck(request);
    }
    if (
      method === "POST" &&
      (path.startsWith("/api/v1/admin/environments/") || path.startsWith("/api/v1/admin/apps/")) &&
      path.endsWith("/principal-authority")
    ) {
      return this.handlePrincipalAuthority(request);
    }
    if (path.startsWith("/api/v1/files/")) {
      return this.handleFiles(request, url);
    }
    if (path.startsWith("/v1/notifications/environments/")) {
      return this.handleNotifications(request, url);
    }
    if (path.startsWith("/api/v1/realtime/environments/")) {
      return this.handleRealtime(request);
    }
    if (path.startsWith("/api/v1/processing/environments/")) {
      return this.handleProcessing(request, url);
    }
    if (
      method === "POST" &&
      (path.startsWith("/api/v1/admin/apps/") || path.startsWith("/api/v1/admin/environments/")) &&
      path.endsWith("/audit-events")
    ) {
      return this.handleAuditEvents(request);
    }
    if (
      method === "POST" &&
      (path.startsWith("/api/v1/admin/apps/") || path.startsWith("/api/v1/admin/environments/")) &&
      path.endsWith("/usage")
    ) {
      return this.handleUsage(request);
    }
    if (path.startsWith("/api/v1/admin/environments/")) {
      const handled = this.steps2To6.handleAdminEnvironment(request, url);
      if (handled) return handled;
    }
    return this.unsupportedRoute(method, path);
  }

  private handleOAuthAuthorityCheck(request: FakeCustdRecordedRequest): FakeCustdResponse {
    const body = request.json as { accessToken?: unknown } | undefined;
    const token = typeof body?.accessToken === "string" ? body.accessToken.trim() : "";
    if (!token) {
      return problem(400, "invalid_request", "accessToken is required", request.method, request.path);
    }
    const revokedReason = this.revokedTokens.get(token);
    if (revokedReason) {
      return json(200, { authorized: false, reason: revokedReason });
    }
    const binding = this.tokenPrincipals.get(token);
    if (binding) {
      const decision = this.principalAuthority.get(`${binding.orgId}:${binding.principalId}`);
      if (decision) {
        return json(200, { authorized: decision.authorized, reason: decision.reason });
      }
    }
    return json(200, { authorized: false, reason: "unknown_principal" });
  }

  private handlePrincipalAuthority(request: FakeCustdRecordedRequest): FakeCustdResponse {
    const body = request.json as AppPrincipalAuthorityRequest | undefined;
    if (!body || typeof body.organisationId !== "string" || typeof body.principalId !== "string") {
      return problem(400, "invalid_request", "invalid principal authority payload", request.method, request.path);
    }
    const decision = this.principalAuthority.get(`${body.organisationId}:${body.principalId}`) ?? {
      authorized: false,
      reason: "unknown_principal" as const,
    };
    return json(200, decision);
  }

  private handleFiles(request: FakeCustdRecordedRequest, url: URL): FakeCustdResponse {
    const parts = splitPath(request.path.slice("/api/v1/files/".length));
    if (parts.length === 2 && parts[0] === "downloads" && request.method === "GET") {
      return this.handleFileDownload(parts[1], request.path);
    }
    if (parts.length < 3 || parts[0] !== "organisations" || parts[2] !== "files") {
      return this.unsupportedRoute(request.method, request.path);
    }
    const orgId = parts[1];
    if (parts.length === 3 && request.method === "POST") {
      return this.handleFileUpload(request, url, orgId);
    }
    if (parts.length === 3 && request.method === "GET") {
      return this.handleFileList(url, orgId);
    }
    if (parts.length === 4 && parts[3] === "lookup-idempotency" && request.method === "POST") {
      return this.handleFileLookupIdempotency(request, orgId);
    }
    if (parts.length === 4 && request.method === "GET") {
      return this.handleFileGet(orgId, parts[3], request.path);
    }
    if (parts.length === 4 && request.method === "DELETE") {
      return this.handleFileDelete(orgId, parts[3], request.path);
    }
    if (parts.length === 5 && parts[4] === "grants" && request.method === "POST") {
      return this.handleFileCreateGrant(request, orgId, parts[3]);
    }
    if (parts.length === 5 && parts[4] === "content" && request.method === "PUT") {
      return this.handleFileReplaceContent(request, url, orgId, parts[3]);
    }
    return this.unsupportedRoute(request.method, request.path);
  }

  private handleFileUpload(request: FakeCustdRecordedRequest, url: URL, orgId: string): FakeCustdResponse {
    const idemKey = (request.headers["idempotency-key"] ?? "").trim();
    if (idemKey) {
      const existingId = this.filesByIdempotency.get(orgId)?.get(idemKey);
      const existing = existingId ? this.filesByOrg.get(orgId)?.get(existingId) : undefined;
      if (existing) {
        return json(200, existing.record);
      }
    }

    const bytes = request.bodyBytes ?? new TextEncoder().encode(request.body ?? "");
    const nowIso = new Date(this.now()).toISOString();
    const fileId = this.nextUuid("01950000-0000-7000-8100");
    const versionId = this.nextUuid("01950000-0000-7000-8200");
    const contentType = url.searchParams.get("declaredContentType") || "application/octet-stream";
    const profile = url.searchParams.get("profile") || "document";
    const filename = url.searchParams.get("filename") || "upload.bin";
    const sha256Hex = createHash("sha256").update(bytes).digest("hex");

    const record: AppFileRecord = {
      fileId,
      currentVersionId: versionId,
      profile,
      createdBySubject: "client:fake-app-server",
      createdAt: nowIso,
      updatedAt: nowIso,
      companyId: this.companyId,
      projectId: this.projectId,
      environmentId: this.environmentId,
      organisationId: orgId,
      originalFilename: filename,
      byteSize: bytes.byteLength,
      sha256Hex,
      declaredContentType: contentType,
      detectedContentType: contentType,
    };

    let orgMap = this.filesByOrg.get(orgId);
    if (!orgMap) {
      orgMap = new Map();
      this.filesByOrg.set(orgId, orgMap);
    }
    orgMap.set(fileId, { record, content: new Uint8Array(bytes), idempotencyKey: idemKey || undefined });
    if (idemKey) {
      let idemMap = this.filesByIdempotency.get(orgId);
      if (!idemMap) {
        idemMap = new Map();
        this.filesByIdempotency.set(orgId, idemMap);
      }
      idemMap.set(idemKey, fileId);
    }
    return json(201, record);
  }

  private handleFileReplaceContent(
    request: FakeCustdRecordedRequest,
    url: URL,
    orgId: string,
    fileId: string,
  ): FakeCustdResponse {
    const stored = this.filesByOrg.get(orgId)?.get(fileId);
    if (!stored) {
      return problem(404, "file_not_found", "file not found", request.method, request.path);
    }
    const bytes = request.bodyBytes ?? new TextEncoder().encode(request.body ?? "");
    stored.content = new Uint8Array(bytes);
    stored.record = {
      ...stored.record,
      currentVersionId: this.nextUuid("01950000-0000-7000-8200"),
      byteSize: bytes.byteLength,
      sha256Hex: createHash("sha256").update(bytes).digest("hex"),
      updatedAt: new Date(this.now()).toISOString(),
      originalFilename: url.searchParams.get("filename") || stored.record.originalFilename,
      declaredContentType: url.searchParams.get("declaredContentType") || stored.record.declaredContentType,
      detectedContentType: url.searchParams.get("declaredContentType") || stored.record.detectedContentType,
    };
    return json(200, stored.record);
  }

  private handleFileList(url: URL, orgId: string): FakeCustdResponse {
    const profileFilter = url.searchParams.get("profile") ?? "";
    const orgMap = this.filesByOrg.get(orgId);
    let files = orgMap ? [...orgMap.values()].map((item) => item.record) : [];
    if (profileFilter) {
      files = files.filter((file) => file.profile === profileFilter);
    }
    files.sort((a, b) => a.fileId.localeCompare(b.fileId));
    const total = files.length;
    const offset = Number(url.searchParams.get("offset") ?? "0") || 0;
    const limit = Number(url.searchParams.get("limit") ?? "0") || 0;
    if (offset > 0) {
      files = files.slice(offset);
    }
    if (limit > 0) {
      files = files.slice(0, limit);
    }
    return json(200, { files, total });
  }

  private handleFileLookupIdempotency(request: FakeCustdRecordedRequest, orgId: string): FakeCustdResponse {
    const body = request.json as { keys?: string[] } | undefined;
    const keys = Array.isArray(body?.keys) ? body.keys : [];
    const matches: Array<{ idempotencyKey: string; file: AppFileRecord }> = [];
    for (const key of keys) {
      const fileId = this.filesByIdempotency.get(orgId)?.get(key);
      const stored = fileId ? this.filesByOrg.get(orgId)?.get(fileId) : undefined;
      if (stored) {
        matches.push({ idempotencyKey: key, file: stored.record });
      }
    }
    return json(200, { matches });
  }

  private handleFileGet(orgId: string, fileId: string, path: string): FakeCustdResponse {
    const stored = this.filesByOrg.get(orgId)?.get(fileId);
    if (!stored) {
      return problem(404, "file_not_found", "file not found", "GET", path);
    }
    return json(200, stored.record);
  }

  private handleFileDelete(orgId: string, fileId: string, path: string): FakeCustdResponse {
    const orgMap = this.filesByOrg.get(orgId);
    const stored = orgMap?.get(fileId);
    if (!stored || !orgMap) {
      return problem(404, "file_not_found", "file not found", "DELETE", path);
    }
    if (stored.idempotencyKey) {
      this.filesByIdempotency.get(orgId)?.delete(stored.idempotencyKey);
    }
    orgMap.delete(fileId);
    return { status: 204, headers: {} };
  }

  private handleFileCreateGrant(request: FakeCustdRecordedRequest, orgId: string, fileId: string): FakeCustdResponse {
    const stored = this.filesByOrg.get(orgId)?.get(fileId);
    if (!stored) {
      return problem(404, "file_not_found", "file not found", request.method, request.path);
    }
    const body = (request.json ?? {}) as { disposition?: string; ttlSeconds?: number };
    const ttlSeconds = body.ttlSeconds && body.ttlSeconds > 0 ? body.ttlSeconds : 300;
    const disposition = body.disposition || "attachment";
    this.sequence += 1;
    const grantToken = `fake-grant-${this.sequence}`;
    const expiresAt = new Date(this.now() + ttlSeconds * 1000).toISOString();
    this.downloadGrants.set(grantToken, { orgId, fileId, disposition, expiresAt });
    return json(201, {
      grantToken,
      downloadUrl: `/api/v1/files/downloads/${grantToken}`,
      disposition,
      expiresAt,
    });
  }

  private handleFileDownload(grantToken: string, path: string): FakeCustdResponse {
    const grant = this.downloadGrants.get(grantToken);
    const stored = grant ? this.filesByOrg.get(grant.orgId)?.get(grant.fileId) : undefined;
    if (!grant || !stored) {
      return problem(404, "grant_not_found", "download grant not found", "GET", path);
    }
    return {
      status: 200,
      headers: {
        "content-type": stored.record.detectedContentType,
        "content-disposition": contentDisposition(grant.disposition, stored.record.originalFilename),
      },
      bodyBytes: new Uint8Array(stored.content),
    };
  }

  private handleNotifications(request: FakeCustdRecordedRequest, url: URL): FakeCustdResponse {
    const parts = splitPath(request.path.slice("/v1/notifications/environments/".length));
    if (parts.length < 2) {
      return this.unsupportedRoute(request.method, request.path);
    }
    const envId = parts[0];
    if (parts.length === 2 && parts[1] === "send" && request.method === "POST") {
      const body = request.json as SendAppNotificationRequest | undefined;
      if (!body?.sourceKey || !body.templateKey) {
        return problem(400, "invalid_request", "templateKey and sourceKey are required", request.method, request.path);
      }
      const nowIso = new Date(this.now()).toISOString();
      const channel = body.recipientPhone && !body.recipientEmail ? "sms" : "email";
      const state = body.scheduledAt ? "scheduled" : "sent";
      const templateVersion = body.version && body.version > 0 ? body.version : 1;
      const messageUuid = this.nextUuid("01950000-0000-7000-8300");
      const deliveryUuid = this.nextUuid("01950000-0000-7000-8400");
      const record: FakeSentNotification = {
        appSlug: envId,
        sourceKey: body.sourceKey,
        messageUuid,
        deliveryUuid,
        channel,
        templateKey: body.templateKey,
        templateVersion,
        recipientEmail: body.recipientEmail,
        recipientPhone: body.recipientPhone,
        variables: body.variables,
        state,
        scheduledAt: body.scheduledAt,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      this.notificationsByKey.set(`${envId}:${body.sourceKey}`, record);
      this.sentNotifications.push(record);
      return json(202, {
        messageUuid,
        deliveryUuid,
        sourceKey: body.sourceKey,
        channel,
        templateKey: body.templateKey,
        templateVersion,
        state,
        ...(body.scheduledAt ? { scheduledAt: body.scheduledAt } : {}),
      });
    }
    if (parts.length === 3 && parts[1] === "deliveries" && request.method === "GET") {
      const record = this.notificationsByKey.get(`${envId}:${parts[2]}`);
      if (!record) {
        return problem(404, "notification_not_found", "notification not found", request.method, request.path);
      }
      return json(200, {
        messageUuid: record.messageUuid,
        deliveryUuid: record.deliveryUuid,
        sourceKey: record.sourceKey,
        environmentId: record.appSlug,
        channel: record.channel,
        state: record.state,
        attemptCount: record.state === "sent" ? 1 : 0,
        createdAt: record.createdAt,
        updatedAt: record.updatedAt,
        ...(record.scheduledAt ? { scheduledAt: record.scheduledAt } : {}),
        ...(record.cancelledAt ? { cancelledAt: record.cancelledAt } : {}),
        ...(record.state === "sent" ? { sentAt: record.createdAt } : {}),
      });
    }
    if (parts.length === 2 && parts[1] === "cancel" && request.method === "POST") {
      const body = request.json as { sourceKey?: string } | undefined;
      const record = body?.sourceKey ? this.notificationsByKey.get(`${envId}:${body.sourceKey}`) : undefined;
      if (!record) {
        return problem(404, "notification_not_found", "notification not found", request.method, request.path);
      }
      const nowIso = new Date(this.now()).toISOString();
      record.state = "cancelled";
      record.cancelledAt = nowIso;
      record.updatedAt = nowIso;
      return json(200, {
        messageUuid: record.messageUuid,
        deliveryUuid: record.deliveryUuid,
        sourceKey: record.sourceKey,
        state: record.state,
        cancelledAt: nowIso,
      });
    }
    if (parts.length === 2 && parts[1] === "captured-messages" && request.method === "GET") {
      const messages = [...this.notificationsByKey.values()]
        .filter((rec) => rec.appSlug === envId)
        .map((rec) => ({
          id: rec.messageUuid,
          environmentId: rec.appSlug,
          channel: rec.channel,
          recipient: rec.recipientEmail ?? rec.recipientPhone ?? "",
          templateKey: rec.templateKey,
          sourceKey: rec.sourceKey,
          createdAt: rec.createdAt,
          expiresAt: new Date(Date.parse(rec.createdAt) + 86_400_000).toISOString(),
        }));
      return json(200, { messages });
    }
    if (parts.length === 3 && parts[1] === "captured-messages" && request.method === "GET") {
      const rec = [...this.notificationsByKey.values()].find(
        (item) => item.appSlug === envId && item.messageUuid === parts[2],
      );
      if (!rec) {
        return problem(404, "captured_message_not_found", "captured message not found", request.method, request.path);
      }
      return json(200, {
        id: rec.messageUuid,
        environmentId: rec.appSlug,
        channel: rec.channel,
        recipient: rec.recipientEmail ?? rec.recipientPhone ?? "",
        templateKey: rec.templateKey,
        sourceKey: rec.sourceKey,
        createdAt: rec.createdAt,
        expiresAt: new Date(Date.parse(rec.createdAt) + 86_400_000).toISOString(),
      });
    }
    if (parts.length === 2 && parts[1] === "captured-messages" && request.method === "DELETE") {
      let deletedCount = 0;
      for (const [key, rec] of this.notificationsByKey.entries()) {
        if (rec.appSlug === envId) {
          this.notificationsByKey.delete(key);
          deletedCount += 1;
        }
      }
      return json(200, { deletedCount });
    }
    return this.steps2To6.handleNotifications(request, url) ?? this.unsupportedRoute(request.method, request.path);
  }

  private handleProcessing(request: FakeCustdRecordedRequest, url: URL): FakeCustdResponse {
    const parts = splitPath(request.path.slice("/api/v1/processing/environments/".length));
    if (parts.length === 2 && parts[1] === "status" && request.method === "GET") {
      return json(200, { environmentId: parts[0], status: "ready", workerCount: 1 });
    }
    return this.steps2To6.handleProcessing(request, url) ?? this.unsupportedRoute(request.method, request.path);
  }

  private handleRealtime(request: FakeCustdRecordedRequest): FakeCustdResponse {
    const parts = splitPath(request.path.slice("/api/v1/realtime/environments/".length));
    if (parts.length !== 2) {
      return this.unsupportedRoute(request.method, request.path);
    }
    const [slug, action] = parts;
    if (action === "changes" && request.method === "POST") {
      const body = request.json as { changes?: AppRealtimeChange[] } | undefined;
      const changes = Array.isArray(body?.changes) ? body.changes : [];
      const nowIso = new Date(this.now()).toISOString();
      this.publishedChanges.push({ appSlug: slug, changes: [...changes], publishedAt: nowIso });
      this.realtimeLastPublish.set(slug, nowIso);
      this.realtimeAccepted.set(slug, (this.realtimeAccepted.get(slug) ?? 0) + changes.length);
      return json(202, { accepted: changes.length });
    }
    if (action === "grants" && request.method === "POST") {
      const body = (request.json ?? {}) as { channels?: string[]; ttlSeconds?: number };
      const ttlSeconds = body.ttlSeconds && body.ttlSeconds > 0 ? body.ttlSeconds : 300;
      this.sequence += 1;
      const token = `v1.fake-realtime-grant-${this.sequence}`;
      const expiresAt = new Date(this.now() + ttlSeconds * 1000).toISOString();
      this.realtimeGrants.push({
        appSlug: slug,
        channels: Array.isArray(body.channels) ? [...body.channels] : [],
        token,
        expiresAt,
      });
      return json(201, { token, expiresAt });
    }
    if (action === "status" && request.method === "GET") {
      const accepted = this.realtimeAccepted.get(slug) ?? 0;
      const lastPublishedAt = this.realtimeLastPublish.get(slug);
      const status: AppRealtimeStatus = {
        state: lastPublishedAt ? "live" : "idle",
        ...(lastPublishedAt ? { lastPublishedAt } : {}),
        accepted: { lastHour: accepted, last24Hours: accepted },
        rateLimited: { lastHour: 0, last24Hours: 0 },
        refused: { lastHour: 0, last24Hours: 0 },
        connections: 0,
        subscriptions: 0,
        limits: {
          changesPerBatch: 100,
          publishRatePerApp: 20,
          publishBurstPerApp: 40,
          publishRatePerTenant: 200,
          grantRatePerApp: 50,
          channelsPerGrant: 16,
          minGrantTtlSeconds: 60,
          maxGrantTtlSeconds: 900,
          maxChannelSubscriptions: 1000,
        },
      };
      return json(200, status);
    }
    return this.unsupportedRoute(request.method, request.path);
  }

  private handleAuditEvents(request: FakeCustdRecordedRequest): FakeCustdResponse {
    const body = request.json as { events?: AppAuditEvent[] } | undefined;
    const events = Array.isArray(body?.events) ? body.events : [];
    const parts = splitPath(request.path);
    const scope = parts.length >= 2 ? parts[parts.length - 2] : "";
    let recorded = 0;
    let duplicates = 0;
    for (const event of events) {
      const key = `${scope}:${event.eventId}`;
      if (this.auditSeen.has(key)) {
        duplicates += 1;
        continue;
      }
      this.auditSeen.add(key);
      this.auditEvents.push({ scope, event });
      recorded += 1;
    }
    return json(200, { recorded, duplicates });
  }

  private handleUsage(request: FakeCustdRecordedRequest): FakeCustdResponse {
    const body = request.json as { facts?: AppUsageFact[] } | undefined;
    const facts = Array.isArray(body?.facts) ? body.facts : [];
    const parts = splitPath(request.path);
    const scope = parts.length >= 2 ? parts[parts.length - 2] : "";
    let recorded = 0;
    let duplicates = 0;
    for (const fact of facts) {
      const key = `${scope}:${fact.sequence}`;
      if (this.usageSeen.has(key)) {
        duplicates += 1;
        continue;
      }
      this.usageSeen.add(key);
      this.usageFacts.push({ scope, fact });
      recorded += 1;
    }
    return json(200, { recorded, duplicates });
  }

  private unsupportedRoute(method: string, path: string): FakeCustdResponse {
    return problem(
      404,
      FAKE_CUSTD_UNSUPPORTED_ROUTE_CODE,
      `FakeCustd does not implement ${method} ${path}`,
      method,
      path,
    );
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

  private nextUuid(prefix: string): string {
    this.sequence += 1;
    return `${prefix}-${String(this.sequence).padStart(12, "0")}`;
  }
}
