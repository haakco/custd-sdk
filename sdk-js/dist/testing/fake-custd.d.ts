import type { AppRealtimeChange } from "../admin-app-realtime.js";
import type { AppAuditEvent, AppPrincipalAuthorityDecision, AppUsageFact, OrgMember } from "../admin-auth-project-calls.js";
import type { AppFileRecord } from "../app-files-calls.js";
import type { BrowserSignIn, SignInSession, SignInStorage } from "../browser-sign-in.js";
import type { CaptureExceptionRequest } from "../error-capture.js";
import { type HostedAppCapability, type HostedAppDiscovery, type HostedAppOptions } from "../hosted-app.js";
export declare const FAKE_CUSTD_ORIGIN = "https://app.custd.test";
export declare const FAKE_CUSTD_SITE_KEY = "site_pk_fake";
export declare const FAKE_CUSTD_API_PATH = "/__custd";
export declare const FAKE_CUSTD_AUTH_PATH = "/__auth";
export declare const FAKE_CUSTD_DEFAULT_ENVIRONMENT_ID = "01a104c3-fd1a-7f1e-8cf4-442b200c62dc";
export declare const FAKE_CUSTD_DEFAULT_AUDIENCE = "custd-fake-app";
export declare const FAKE_CUSTD_UNSUPPORTED_ROUTE_CODE = "unsupported_fake_route";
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
export type FakeCustdRecordedRequest = FakeCustdRequest & {
    path: string;
    json?: unknown;
};
/** One event the hosted app's tracker was handed. */
export type FakeTrackedEvent = {
    eventTypeSlug: string;
    payload?: Record<string, unknown>;
};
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
/** Sign-in storage held in memory, for tests that have no `sessionStorage`. */
export declare function memorySignInStorage(): SignInStorage;
/** Signs `user` in through the real PKCE flow of `signIn`, against the fake's authorize and token endpoints. */
export declare function signInWithFake(fake: FakeCustd, signIn: BrowserSignIn, user?: string): Promise<SignInSession>;
export declare class FakeCustd {
    readonly origin: string;
    readonly apiBaseUrl: string;
    readonly siteKey: string;
    readonly environmentId: string;
    readonly audience: string;
    /** Every request the fake answered, oldest first. */
    readonly requests: FakeCustdRecordedRequest[];
    /** Every event the hosted app tracked, oldest first. Page views appear as `page-view`. */
    readonly trackedEvents: FakeTrackedEvent[];
    /** Every error the hosted app captured, oldest first. */
    readonly capturedErrors: FakeCapturedError[];
    /** Every notification sent through the app notifications API, oldest first. */
    readonly sentNotifications: FakeSentNotification[];
    /** Every realtime change batch published, oldest first. */
    readonly publishedChanges: FakePublishedRealtimeBatch[];
    /** Every realtime listen-only grant issued, oldest first. */
    readonly realtimeGrants: FakeIssuedRealtimeGrant[];
    /** Every app audit event recorded, oldest first. */
    readonly auditEvents: FakeRecordedAuditEvent[];
    /** Every app usage fact recorded, oldest first. */
    readonly usageFacts: FakeRecordedUsageFact[];
    private readonly clientId;
    private readonly companyId;
    private readonly projectId;
    private readonly keyId;
    private readonly now;
    private readonly capabilities;
    private readonly codes;
    private keyPair;
    private sequence;
    private userCount;
    private readonly revokedTokens;
    private readonly tokenPrincipals;
    private readonly principalAuthority;
    private readonly filesByOrg;
    private readonly filesByIdempotency;
    private readonly downloadGrants;
    private readonly notificationsByKey;
    private readonly realtimeLastPublish;
    private readonly realtimeAccepted;
    private readonly auditSeen;
    private readonly usageSeen;
    private readonly steps2To6;
    constructor(options?: FakeCustdOptions);
    /** Seeds an organisation member for Steps 2–6 team tests. */
    addOrgMember(orgId: string, member: OrgMember): void;
    /**
     * Puts a durable job in a status that only Custd's runner sets, such as `needs_attention`, so a
     * test can retry it.
     */
    setJobStatus(jobId: string, status: string): void;
    discovery(): HostedAppDiscovery;
    /** Options for `startHostedApp` (or `CustdHostedAppProvider`) that reach this fake. */
    hostedAppOptions(): HostedAppOptions;
    /** Returns the published JWKS document containing the fake's ephemeral RS256 public key. */
    jwks(): {
        keys: Array<Record<string, unknown>>;
    };
    /**
     * Signs a real RS256 application access token with FakeCustd's ephemeral keypair
     * so `ApplicationTokenVerifier` verifies it offline, and registers the principal
     * as authorized unless explicitly overridden.
     */
    mintToken(principal?: FakePrincipal): string;
    /** Configures the authority decision for an `(organisationId, principalId)` pair. */
    setPrincipalAuthority(orgId: string, principalId: string, decision: AppPrincipalAuthorityDecision): void;
    /** Marks a principal unauthorized with the given reason. */
    revokePrincipal(orgId: string, principalId: string, reason?: AppPrincipalAuthorityDecision["reason"]): void;
    /** Marks a specific access token denied by `/oauth/authority-check`. */
    revokeToken(token: string, reason?: string): void;
    /** Returns the stored bytes for an organisation's file, if present. */
    fileContent(orgId: string, fileId: string): Uint8Array | undefined;
    private ensureKeyPair;
    private recordingTracker;
    private recordingErrorCapture;
    /** Approves a sign-in as `user` (a new user when absent) and returns the redirect back to the app. */
    authorize(authorizationUrl: string, user?: string): string;
    /** The fake as a `fetch`, for the SDK's clients. */
    readonly fetch: typeof fetch;
    /** Answers one request, as a browser route interceptor hands it over. */
    handle(raw: FakeCustdRequest): FakeCustdResponse;
    private dispatchAppRoute;
    private handleOAuthAuthorityCheck;
    private handlePrincipalAuthority;
    private handleFiles;
    private handleFileUpload;
    private handleFileReplaceContent;
    private handleFileList;
    private handleFileLookupIdempotency;
    private handleFileGet;
    private handleFileDelete;
    private handleFileCreateGrant;
    private handleFileDownload;
    private handleNotifications;
    private handleProcessing;
    private handleRealtime;
    private handleAuditEvents;
    private handleUsage;
    private unsupportedRoute;
    private auth;
    private token;
    private nextUuid;
}
