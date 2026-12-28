import { useEffect, useRef } from "react";
/** An app endpoint's refusal, with the HTTP status that tells "nothing here" apart from a failure. */
export class AppEndpointError extends Error {
    constructor(message, status) {
        super(message);
        this.status = status;
        this.name = "AppEndpointError";
    }
}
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
        const detail = errorDetail(await response.text());
        throw new AppEndpointError(detail || `Request failed (${response.status})`, response.status);
    }
    if (response.status === 204) {
        return undefined;
    }
    return (await response.json());
}
/** The `message` of a JSON error answer, or the plain text itself. */
function errorDetail(body) {
    const text = body.trim();
    if (!text.startsWith("{"))
        return text;
    try {
        const { message } = JSON.parse(text);
        return typeof message === "string" ? message : "";
    }
    catch {
        return text;
    }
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
