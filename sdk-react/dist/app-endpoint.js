import { useEffect, useRef } from "react";
export async function fetchAppJson(url, init, options) {
    const extraHeaders = options?.headers ? await options.headers() : undefined;
    const headers = new Headers(extraHeaders);
    if (init?.headers) {
        new Headers(init.headers).forEach((value, key) => {
            headers.set(key, value);
        });
    }
    if (init?.body && !(init.body instanceof FormData) && !headers.has("content-type")) {
        headers.set("content-type", "application/json");
    }
    const response = await fetch(url, { ...init, headers });
    if (!response.ok) {
        const detail = (await response.text()).trim();
        throw new Error(detail || `Request failed (${response.status})`);
    }
    if (response.status === 204) {
        return undefined;
    }
    return (await response.json());
}
export function formatComponentError(error, fallback) {
    if (error instanceof Error && error.message.trim() !== "") {
        return error.message;
    }
    return fallback;
}
export function isSafeActionUrl(value) {
    if (!value)
        return false;
    const trimmed = value.trim();
    if (trimmed.startsWith("/") && !trimmed.startsWith("//"))
        return true;
    if (!URL.canParse(trimmed))
        return false;
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
}
/** Closes a popover on Escape (returning focus to the trigger) or outside pointer/focus events. */
export function usePopoverDismissal(open, close) {
    const root = useRef(null);
    const trigger = useRef(null);
    useEffect(() => {
        if (!open)
            return;
        const onKeyDown = (event) => {
            if (event.key !== "Escape")
                return;
            event.preventDefault();
            close();
            trigger.current?.focus();
        };
        const onOutside = (event) => {
            if (!root.current?.contains(event.target)) {
                close();
            }
        };
        document.addEventListener("keydown", onKeyDown);
        document.addEventListener("pointerdown", onOutside);
        document.addEventListener("focusin", onOutside);
        return () => {
            document.removeEventListener("keydown", onKeyDown);
            document.removeEventListener("pointerdown", onOutside);
            document.removeEventListener("focusin", onOutside);
        };
    }, [open, close]);
    return { root, trigger };
}
