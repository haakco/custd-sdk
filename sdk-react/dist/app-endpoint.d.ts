export type AppEndpointOptions = {
    headers?: () => Record<string, string> | Promise<Record<string, string>>;
};
export declare function fetchAppJson<T>(url: string, init?: RequestInit, options?: AppEndpointOptions): Promise<T>;
export declare function formatComponentError(error: unknown, fallback: string): string;
export declare function isSafeActionUrl(value: string | undefined): value is string;
/** Closes a popover on Escape (returning focus to the trigger) or outside pointer/focus events. */
export declare function usePopoverDismissal(open: boolean, close: () => void): {
    root: import("react").RefObject<HTMLDivElement | null>;
    trigger: import("react").RefObject<HTMLButtonElement | null>;
};
