import { AppPushChannel, appRealtimeUrl, globalWebSocketFactory, withinTime, } from "./app-push.js";
// Realtime channel watching with automatic polling fallback. Push replaces the fast polling timer
// while keeping a slow safety poll; whenever the socket is down or grant issuance fails, polling
// takes over and the socket reconnects with jittered backoff.
export const APP_LIVE_STATUSES = {
    /** No answer yet. */
    loading: "loading",
    /** The last poll confirmed the data. */
    fresh: "fresh",
    /** The last poll confirmed there is nothing yet, such as no forecast run. */
    empty: "empty",
    /** The data is from an earlier poll; the last one failed and is being retried. */
    stale: "stale",
    /** The last poll got no answer; retried with backoff and as soon as the browser is online. */
    offline: "offline",
    /** Refused (link revoked or expired, key refused), or failing before any data arrived. */
    error: "error",
};
export const APP_LIVE_DEFAULT_INTERVAL_MS = 5000;
/** The safety poll interval while pushed changes carry a watch. */
export const APP_LIVE_PUSHED_INTERVAL_MS = 60000;
const DEFAULT_MAX_BACKOFF_MS = 60000;
const DEFAULT_LOAD_TIMEOUT_MS = 30000;
function pageHidden() {
    return globalThis.document?.hidden === true;
}
/** Delivery mode of a watched realtime channel. */
export const APP_CHANNEL_WATCH_MODES = {
    /** Opening or authenticating the push connection. */
    connecting: "connecting",
    /** Push subscription is active; only the slow safety poll runs. */
    live: "live",
    /** Push is down, unavailable, or grant failed; periodic polling is carrying updates. */
    polling: "polling",
};
/**
 * Watches an app realtime channel, combining push (`AppPushChannel`) with periodic polling fallback.
 *
 * Push replaces the fast polling timer while keeping a 60-second safety poll. Whenever the socket
 * is down or `getGrant` fails, polling takes over automatically and the socket/grant retries with
 * jittered backoff. Closing the last watch closes the socket cleanly (`1000`).
 */
export function watchChannel(options) {
    const pollIntervalMs = options.pollIntervalMs ?? APP_LIVE_DEFAULT_INTERVAL_MS;
    const safetyPollIntervalMs = options.safetyPollIntervalMs ?? APP_LIVE_PUSHED_INTERVAL_MS;
    const maxBackoffMs = options.maxBackoffMs ?? DEFAULT_MAX_BACKOFF_MS;
    const loadTimeoutMs = options.loadTimeoutMs ?? DEFAULT_LOAD_TIMEOUT_MS;
    const pushChannel = resolveChannelPush(options);
    let stopped = false;
    let pushed = false;
    let mode = pushChannel ? APP_CHANNEL_WATCH_MODES.connecting : APP_CHANNEL_WATCH_MODES.polling;
    let lastRevision;
    let failures = 0;
    let inFlight = false;
    let loading;
    let pending;
    let timer;
    const getState = () => (lastRevision === undefined ? { mode } : { mode, lastRevision });
    const emitState = () => {
        options.onStateChange?.(getState());
    };
    const clearTimer = () => {
        if (timer !== undefined)
            clearTimeout(timer);
        timer = undefined;
    };
    const schedule = () => {
        clearTimer();
        if (stopped || pageHidden())
            return;
        // A failed load is retried from the poll interval: push says nothing about a load that is due.
        const interval = pushed && failures === 0 ? Math.max(safetyPollIntervalMs, pollIntervalMs) : pollIntervalMs;
        const delay = Math.min(interval * 2 ** failures, Math.max(maxBackoffMs, interval));
        const reason = pushed ? "safety_poll" : "poll";
        timer = setTimeout(() => {
            timer = undefined;
            void runChange(reason, lastRevision);
        }, delay);
    };
    const runChange = async (reason, revision) => {
        if (stopped)
            return;
        if (inFlight) {
            pending = { reason, revision };
            return;
        }
        clearTimer();
        inFlight = true;
        const controller = new AbortController();
        loading = controller;
        const event = revision === undefined ? { channel: options.channel, reason } : { channel: options.channel, reason, revision };
        try {
            await withinTime(loadTimeoutMs, () => options.onChange(event, controller.signal));
            failures = 0;
        }
        catch (error) {
            controller.abort(error);
            failures += 1;
        }
        finally {
            inFlight = false;
        }
        if (stopped)
            return;
        if (pending) {
            const next = pending;
            pending = undefined;
            void runChange(next.reason, next.revision);
            return;
        }
        schedule();
    };
    const triggerNow = (reason, revision) => {
        if (stopped || pageHidden())
            return;
        clearTimer();
        void runChange(reason, revision);
    };
    const setPushed = (on) => {
        if (stopped)
            return;
        const dropped = pushed && !on;
        const nextMode = on ? APP_CHANNEL_WATCH_MODES.live : APP_CHANNEL_WATCH_MODES.polling;
        const modeChanged = mode !== nextMode;
        pushed = on;
        mode = nextMode;
        if (modeChanged)
            emitState();
        if (on) {
            clearTimer();
            if (!inFlight)
                schedule();
        }
        else if (dropped) {
            triggerNow("poll", lastRevision);
        }
        else if (!inFlight && timer === undefined) {
            schedule();
        }
    };
    const onVisibility = () => {
        if (pageHidden())
            clearTimer();
        else
            triggerNow("poll", lastRevision);
    };
    const onOnline = () => {
        triggerNow("poll", lastRevision);
    };
    globalThis.document?.addEventListener("visibilitychange", onVisibility);
    globalThis.addEventListener?.("online", onOnline);
    if (!pageHidden())
        void runChange("poll");
    const stopPush = pushChannel?.watchChannel({ channel: options.channel, getGrant: options.getGrant }, {
        changed: ({ reason, revision }) => {
            if (stopped)
                return;
            if (reason === "pushed" && revision !== undefined && lastRevision !== undefined && revision <= lastRevision) {
                return;
            }
            if (revision !== undefined && (lastRevision === undefined || revision > lastRevision)) {
                lastRevision = revision;
            }
            triggerNow(reason, revision);
        },
        pushed: setPushed,
    });
    return {
        stop: () => {
            if (stopped)
                return;
            stopped = true;
            clearTimer();
            if (inFlight)
                loading?.abort();
            globalThis.document?.removeEventListener("visibilitychange", onVisibility);
            globalThis.removeEventListener?.("online", onOnline);
            stopPush?.();
        },
        refresh: () => {
            if (stopped)
                return;
            clearTimer();
            void runChange("refresh", lastRevision);
        },
        getState,
    };
}
function resolveChannelPush(options) {
    if (options.pushChannel)
        return options.pushChannel;
    if (options.webSocket === null)
        return undefined;
    const url = options.realtimeUrl ?? (options.apiBaseUrl ? appRealtimeUrl(options.apiBaseUrl) : undefined);
    if (!url)
        return undefined;
    const createSocket = options.webSocket ?? globalWebSocketFactory();
    if (!createSocket)
        return undefined;
    return new AppPushChannel(url, createSocket, options.random);
}
