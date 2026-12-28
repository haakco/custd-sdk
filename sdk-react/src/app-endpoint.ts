import { useEffect, useRef } from "react";

export type AppEndpointOptions = {
  headers?: () => Record<string, string> | Promise<Record<string, string>>;
};

/** An app endpoint's refusal, with the HTTP status that tells "nothing here" apart from a failure. */
export class AppEndpointError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "AppEndpointError";
  }
}

export async function fetchAppJson<T>(url: string, init?: RequestInit, options?: AppEndpointOptions): Promise<T> {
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
    return undefined as T;
  }
  return (await response.json()) as T;
}

/** The `message` of a JSON error answer, or the plain text itself. */
function errorDetail(body: string): string {
  const text = body.trim();
  if (!text.startsWith("{")) return text;
  try {
    const { message } = JSON.parse(text) as { message?: unknown };
    return typeof message === "string" ? message : "";
  } catch {
    return text;
  }
}

export function formatComponentError(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim() !== "") {
    return error.message;
  }
  return fallback;
}

export function isSafeActionUrl(value: string | undefined): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
  if (!URL.canParse(trimmed)) return false;
  const parsed = new URL(trimmed);
  return parsed.protocol === "https:" || parsed.protocol === "http:";
}

/** Closes a popover on Escape (returning focus to the trigger) or outside pointer/focus events. */
export function usePopoverDismissal(open: boolean, close: () => void) {
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      close();
      trigger.current?.focus();
    };
    const onOutside = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) {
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
