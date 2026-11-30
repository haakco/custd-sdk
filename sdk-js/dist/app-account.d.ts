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
export type CurrentAppProfileField = {
    fieldKey: string;
    value?: string;
    present: boolean;
    /** Remains true after an explicit clear so apps do not import the old value again. */
    initialized: boolean;
    required: boolean;
    editableBy: string;
    editable: boolean;
};
/**
 * A postal address on the profile API. `country` is ISO 3166-1 alpha-2. `formatted` is derived by Custd
 * on read and ignored on write; writing an address whose parts are all empty clears it.
 */
export type ApplicationProfileAddress = {
    streetAddress?: string;
    locality?: string;
    region?: string;
    postalCode?: string;
    country?: string;
    formatted?: string;
};
export type CurrentAppProfile = {
    fields: CurrentAppProfileField[];
    address?: ApplicationProfileAddress;
    /** False until Custd can verify a phone number; a stored number is the person's own claim. */
    phoneNumberVerified: boolean;
    managedPhoto?: boolean;
};
/** An empty `value` clears an optional field. A given `address` replaces the stored one. */
export type CurrentAppProfileUpdate = {
    values?: {
        fieldKey: string;
        value: string;
    }[];
    address?: ApplicationProfileAddress;
};
export type CurrentAppProfileClientConfig = {
    /** The Custd API base URL; a path prefix, such as a same-origin proxy's, is kept. */
    apiBaseUrl: string;
    /** Returns the current end-user access token with the application's profile scope. */
    accessToken: () => string | Promise<string>;
    fetch?: typeof globalThis.fetch;
};
export declare class CurrentAppProfileError extends Error {
    readonly status: number;
    constructor(status: number);
}
export declare class CurrentAppProfileClient {
    private readonly config;
    private readonly baseUrl;
    private readonly fetch;
    constructor(config: CurrentAppProfileClientConfig);
    read(): Promise<CurrentAppProfile>;
    update(update: CurrentAppProfileUpdate): Promise<CurrentAppProfile>;
    /** Fill only previously uninitialized fields and return the current profile. */
    initialize(update: CurrentAppProfileUpdate): Promise<CurrentAppProfile>;
    private writeFields;
    readPhoto(): Promise<Blob>;
    uploadPhoto(photo: Blob): Promise<CurrentAppProfile>;
    /** Fill a previously uninitialized photo and return the current profile. */
    initializePhoto(photo: Blob): Promise<CurrentAppProfile>;
    private writePhoto;
    removePhoto(): Promise<CurrentAppProfile>;
    private profile;
    private request;
}
