import type { AddContactEmailRequest, AddContactPhoneRequest, ContactEmailPoint, ContactPhonePoint } from "./admin-auth-project-calls.js";
import { type CurrentAppProfile, CurrentAppProfileCalls } from "./app-account-calls.js";
import type { RequestOptions } from "./request.js";
export type CreateAppAccountEntryOptions = {
    /** The trusted issuer that authenticated this application session. */
    issuer: string;
    /** The registered application's serialized HTTPS origin. */
    applicationOrigin: string;
    accessToken: string;
    /**
     * The page on the application origin hosted settings links back to, such as "/mine". Defaults to
     * the application's home. Never pass the current URL blindly: a fragment or path may hold a link token.
     */
    returnPath?: string;
    fetch?: typeof globalThis.fetch;
};
export type AppAccountEntry = {
    actionUrl: string;
    /** A short-lived, one-use credential for the form body. Keep it out of URLs and logs. */
    ticket: string;
};
/** Issue a hosted settings entry ticket for the remembered application session. */
export declare function createAppAccountEntry(options: CreateAppAccountEntryOptions): Promise<AppAccountEntry>;
export type OpenAppAccountSettingsOptions = Omit<CreateAppAccountEntryOptions, "applicationOrigin"> & {
    /** Defaults to the page's own origin, which must be registered for the application. */
    applicationOrigin?: string;
    /** Defaults to the page's document; pass one in tests. */
    document?: Document;
};
/**
 * Open hosted account settings in the same tab from a browser app. It asks the issuer for a one-use
 * ticket and posts it in a native form, so settings shows a verified link back to the app.
 */
export declare function openAppAccountSettings(options: OpenAppAccountSettingsOptions): Promise<void>;
export declare class AppAccountEntryError extends Error {
    readonly status: number;
    constructor(status: number);
}
export type CurrentAppProfileClientConfig = {
    /** The Custd API base URL; a path prefix, such as a same-origin proxy's, is kept. */
    apiBaseUrl: string;
    /** Returns the current end-user access token with the application's profile scope. */
    accessToken: () => string | Promise<string>;
    fetch?: typeof globalThis.fetch;
};
export type CurrentAppProfileErrorDetails = {
    code?: string;
    detail?: string;
    fields?: Record<string, string>;
    retryAt?: string;
};
export declare class CurrentAppProfileError extends Error {
    readonly status: number;
    readonly code?: string;
    readonly detail?: string;
    readonly fields?: Record<string, string>;
    readonly retryAt?: string;
    constructor(status: number, details?: CurrentAppProfileErrorDetails);
}
export declare const CONTACT_POINT_KINDS: readonly ["email", "phone"];
export type ContactPointKind = (typeof CONTACT_POINT_KINDS)[number];
/** All email and phone contact points linked to the signed-in application user. */
export type ContactPointList = {
    emails: ContactEmailPoint[];
    phones: ContactPhonePoint[];
    defaultPhoneRegion?: string;
};
/** One-time verification code submission for a linked email or phone contact point. */
export type ConfirmContactVerificationRequest = {
    code: string;
};
/** Active email or phone verification challenge returned when verification starts. */
export type ContactVerificationChallengeResponse = {
    contactKind: ContactPointKind;
    linkId: string;
    destination: string;
    expiresAt: string;
    lastSentAt: string;
};
export declare class CurrentAppProfileClient extends CurrentAppProfileCalls {
    private readonly config;
    private readonly baseUrl;
    private readonly fetch;
    constructor(config: CurrentAppProfileClientConfig);
    readPhoto(): Promise<Blob>;
    uploadPhoto(photo: Blob): Promise<CurrentAppProfile>;
    /** Fill a previously uninitialized photo and return the current profile. */
    initializePhoto(photo: Blob): Promise<CurrentAppProfile>;
    /** List every email address and phone number linked to the signed-in application user. */
    listContacts(options?: RequestOptions): Promise<ContactPointList>;
    /** Link an additional email address to the signed-in application user. */
    addEmail(body: AddContactEmailRequest, options?: RequestOptions): Promise<ContactEmailPoint>;
    /** Remove a linked email address from the signed-in application user. */
    removeEmail(linkId: string, options?: RequestOptions): Promise<ContactPointList>;
    /** Promote a linked email address to primary. */
    promoteEmail(linkId: string, options?: RequestOptions): Promise<ContactEmailPoint>;
    /** Start a verification challenge for a linked email address. */
    startEmailVerification(linkId: string, options?: RequestOptions): Promise<ContactVerificationChallengeResponse>;
    /** Confirm a linked email address verification challenge with its one-time code. */
    confirmEmailVerification(linkId: string, body: ConfirmContactVerificationRequest, options?: RequestOptions): Promise<ContactEmailPoint>;
    /** Link an additional phone number to the signed-in application user. */
    addPhone(body: AddContactPhoneRequest, options?: RequestOptions): Promise<ContactPhonePoint>;
    /** Remove a linked phone number from the signed-in application user. */
    removePhone(linkId: string, options?: RequestOptions): Promise<ContactPointList>;
    /** Promote a linked phone number to primary. */
    promotePhone(linkId: string, options?: RequestOptions): Promise<ContactPhonePoint>;
    /** Start a verification challenge for a linked phone number. */
    startPhoneVerification(linkId: string, options?: RequestOptions): Promise<ContactVerificationChallengeResponse>;
    /** Confirm a linked phone number verification challenge with its one-time code. */
    confirmPhoneVerification(linkId: string, body: ConfirmContactVerificationRequest, options?: RequestOptions): Promise<ContactPhonePoint>;
    private sendJson;
    private writePhoto;
    private send;
}
