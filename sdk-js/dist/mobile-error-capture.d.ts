/**
 * Pre-sign-in mobile error capture client and React Native global/rejection hook.
 * Strictly posts allowlisted, message-free, PII-free payloads authenticated with a
 * `site_mk_` key to `POST /api/v1/errors/mobile/intake`.
 */
export type MobileErrorPlatform = "javascript" | "react-native" | "ios" | "android";
export type MobileErrorMode = "handled" | "unhandled";
export type MobileErrorFrame = {
    filename: string;
    lineno: number;
    colno?: number;
    function?: string;
};
export type MobileErrorPayload = {
    eventId?: string;
    platform: MobileErrorPlatform;
    exceptionType: string;
    frames: MobileErrorFrame[];
    mode: MobileErrorMode;
    environment: string;
    release?: string;
    correlationId?: string;
    userKeyHash?: string;
};
export type MobileErrorCaptureConfig = {
    baseUrl: string;
    mobileKey: string;
    fetch?: typeof fetch;
    timeoutMs?: number;
};
export type MobileErrorCaptureResult = {
    status: "accepted";
    eventId: string;
} | {
    status: "rate_limited";
    retryAfterSeconds: number;
} | {
    status: "unauthorized";
} | {
    status: "disabled";
} | {
    status: "failed";
    httpStatus?: number;
};
export type ReactNativeErrorUtils = {
    getGlobalHandler?: () => ((error: unknown, isFatal?: boolean) => void) | undefined;
    setGlobalHandler: (handler: (error: unknown, isFatal?: boolean) => void) => void;
};
export type ReactNativeRejectionTarget = {
    enable: (options: {
        allRejections: boolean;
        onUnhandled: (id: number, error: unknown) => void;
        onHandled?: (id: number) => void;
    }) => void;
    disable: () => void;
};
export type InstallReactNativeErrorCaptureOptions = {
    client: Pick<MobileErrorCaptureClient, "capture">;
    environment: string;
    release?: string;
    platform?: MobileErrorPlatform;
    globalErrorUtils?: ReactNativeErrorUtils;
    promiseRejectionTarget?: ReactNativeRejectionTarget;
    onResult?: (result: MobileErrorCaptureResult) => void;
    now?: () => number;
    dedupeWindowMs?: number;
};
export type CaptureStartupErrorOptions = {
    mode?: MobileErrorMode;
    correlationId?: string;
    userKeyHash?: string;
};
export type ReactNativeErrorCaptureHandle = {
    captureStartupError: (error: unknown, opts?: CaptureStartupErrorOptions) => Promise<MobileErrorCaptureResult | null>;
    uninstall: () => void;
};
export declare class MobileErrorCaptureClient {
    private readonly endpoint;
    private readonly mobileKey;
    private readonly send;
    private readonly timeoutMs;
    constructor(config: MobileErrorCaptureConfig);
    /**
     * Validates and posts a strictly allowlisted mobile error payload.
     * Forbidden fields such as message, extra, user, request, and breadcrumbs are never sent.
     */
    capture(payload: MobileErrorPayload): Promise<MobileErrorCaptureResult>;
}
/**
 * Installs React Native unhandled error and optional promise-rejection capture using a
 * `MobileErrorCaptureClient`. Chains to any previous global error handler and deduplicates
 * repeated error instances or recent signatures.
 */
export declare function installReactNativeErrorCapture(options: InstallReactNativeErrorCaptureOptions): ReactNativeErrorCaptureHandle;
/**
 * Picks and validates only the allowlisted fields expected by `POST /api/v1/errors/mobile/intake`.
 */
export declare function buildAllowlistedMobileErrorPayload(input: MobileErrorPayload): MobileErrorPayload;
/**
 * Extracts bounded relative stack frames without URLs, query strings, hashes, or absolute paths.
 */
export declare function extractMobileErrorFrames(error: unknown): MobileErrorFrame[];
