// Self-refreshing reads of app items by conditional polling. One poller serves every watcher
// of the same resource and link; it asks with If-None-Match, so an unchanged item costs one
// 304. Polling pauses while the page is hidden, resumes at once when it is shown again, and
// backs off while requests fail. When the client has a realtime channel, a pushed change
// replaces the timer: the poller polls when told, and falls back to its timer whenever push
// is not carrying it.
import { AppPushChannel, appRealtimeUrl, globalWebSocketFactory, } from "./app-push.js";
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
/** The safety poll interval while pushed changes carry a read. */
export const APP_LIVE_PUSHED_INTERVAL_MS = 60000;
const DEFAULT_MAX_BACKOFF_MS = 60000;
const LOADING = Object.freeze({ status: APP_LIVE_STATUSES.loading });
class AppLivePoller {
    constructor(token, load, intervalMs, maxBackoffMs, push) {
        this.token = token;
        this.load = load;
        this.intervalMs = intervalMs;
        this.maxBackoffMs = maxBackoffMs;
        this.push = push;
        this.state = LOADING;
        this.listeners = new Set();
        this.failures = 0;
        this.inFlight = false;
        this.again = false;
        this.halted = false;
        /** True while the realtime channel carries this read, so no timer is needed. */
        this.pushed = false;
        this.onVisibility = () => {
            if (pageHidden())
                this.clearTimer();
            else if (!this.halted)
                this.pollNow();
        };
        this.onOnline = () => {
            if (!this.halted)
                this.pollNow();
        };
    }
    get idle() {
        return this.listeners.size === 0;
    }
    add(listener) {
        this.listeners.add(listener);
        if (this.listeners.size > 1)
            return;
        globalThis.document?.addEventListener("visibilitychange", this.onVisibility);
        globalThis.addEventListener?.("online", this.onOnline);
        if (!pageHidden())
            void this.poll();
        this.stopPush = this.push?.channel.watch(this.push.target, {
            changed: () => this.pollNow(),
            pushed: (on) => this.setPushed(on),
        });
    }
    remove(listener) {
        this.listeners.delete(listener);
        if (this.listeners.size > 0)
            return;
        this.clearTimer();
        globalThis.document?.removeEventListener("visibilitychange", this.onVisibility);
        globalThis.removeEventListener?.("online", this.onOnline);
        this.stopPush?.();
        this.stopPush = undefined;
        this.pushed = false;
    }
    /** Push took over (no timer) or dropped (poll now, then on the timer again). */
    setPushed(on) {
        const dropped = this.pushed && !on;
        this.pushed = on;
        if (on)
            this.clearTimer();
        else if (dropped)
            this.pollNow();
    }
    /** Polls now, and resumes polling stopped by a refusal. */
    pollNow() {
        this.halted = false;
        if (this.idle || pageHidden())
            return;
        this.clearTimer();
        void this.poll();
    }
    async poll() {
        if (this.inFlight) {
            this.again = true;
            return;
        }
        this.inFlight = true;
        try {
            this.succeed(await this.load(this.etag));
        }
        catch (error) {
            this.fail(error);
        }
        finally {
            this.inFlight = false;
        }
        if (this.idle)
            return;
        if (this.again) {
            this.again = false;
            void this.poll();
            return;
        }
        this.schedule();
    }
    succeed(read) {
        this.failures = 0;
        const at = new Date();
        if (read.status === APP_LIVE_STATUSES.empty) {
            // Only a 200 carries an ETag worth repeating: an empty answer must be asked for again.
            this.etag = undefined;
            this.data = undefined;
            this.publish({ status: APP_LIVE_STATUSES.empty, lastUpdatedAt: at });
            return;
        }
        if (read.status === "modified") {
            this.etag = read.etag ?? undefined;
            this.data = { value: read.data, at };
        }
        else if (this.data) {
            this.data = { value: this.data.value, at };
        }
        if (this.data)
            this.publish({ status: APP_LIVE_STATUSES.fresh, data: this.data.value, lastUpdatedAt: at });
    }
    fail(error) {
        this.failures += 1;
        const kept = this.data ? { data: this.data.value, lastUpdatedAt: this.data.at } : {};
        if (error.terminal) {
            this.halted = true;
            this.publish({ status: APP_LIVE_STATUSES.error, error, retrying: false, ...kept });
        }
        else if (error.status === null) {
            this.publish({ status: APP_LIVE_STATUSES.offline, error, ...kept });
        }
        else if (this.data) {
            this.publish({ status: APP_LIVE_STATUSES.stale, error, data: this.data.value, lastUpdatedAt: this.data.at });
        }
        else {
            this.publish({ status: APP_LIVE_STATUSES.error, error, retrying: true });
        }
    }
    schedule() {
        this.clearTimer();
        if (this.halted || pageHidden())
            return;
        // Pushed changes replace the fast timer; a slow safety poll still notices a socket that went
        // quiet without closing, and a failing poll still retries with backoff.
        const interval = this.pushed ? Math.max(APP_LIVE_PUSHED_INTERVAL_MS, this.intervalMs) : this.intervalMs;
        const delay = Math.min(interval * 2 ** this.failures, Math.max(this.maxBackoffMs, interval));
        this.timer = setTimeout(() => {
            this.timer = undefined;
            void this.poll();
        }, delay);
    }
    clearTimer() {
        if (this.timer !== undefined)
            clearTimeout(this.timer);
        this.timer = undefined;
    }
    publish(state) {
        this.state = state;
        for (const listener of [...this.listeners])
            listener();
    }
}
/** The pollers of one client, keyed by resource, collection item and link. */
export class AppLiveRegistry {
    /** `push`, when given, carries pushed changes for every read watched with a push target. */
    constructor(push) {
        this.push = push;
        this.pollers = new Map();
    }
    watch(key, token, options, load, pushTarget) {
        const interval = options.intervalMs ?? APP_LIVE_DEFAULT_INTERVAL_MS;
        const maxBackoff = options.maxBackoffMs ?? DEFAULT_MAX_BACKOFF_MS;
        const current = () => this.pollers.get(key);
        return {
            getState: () => current()?.state ?? LOADING,
            subscribe: (listener) => {
                let poller = current();
                if (!poller) {
                    const push = this.push && pushTarget ? { channel: this.push, target: pushTarget } : undefined;
                    poller = new AppLivePoller(token, load, interval, maxBackoff, push);
                    this.pollers.set(key, poller);
                }
                const subscribed = poller;
                subscribed.add(listener);
                return () => {
                    subscribed.remove(listener);
                    if (subscribed.idle && this.pollers.get(key) === subscribed)
                        this.pollers.delete(key);
                };
            },
            refresh: () => current()?.pollNow(),
        };
    }
    /** Polls every watched read now, and resubscribes pushed reads whose user token changed. */
    refreshAll() {
        this.push?.refreshCredentials();
        for (const poller of this.pollers.values())
            poller.pollNow();
    }
    /** Polls every watched read of this link now, after a change made through it. */
    refreshToken(token) {
        for (const poller of this.pollers.values()) {
            if (poller.token === token)
                poller.pollNow();
        }
    }
}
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
    const pushChannel = resolveChannelPush(options);
    let stopped = false;
    let pushed = false;
    let mode = pushChannel ? APP_CHANNEL_WATCH_MODES.connecting : APP_CHANNEL_WATCH_MODES.polling;
    let lastRevision;
    let failures = 0;
    let inFlight = false;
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
        const interval = pushed ? Math.max(safetyPollIntervalMs, pollIntervalMs) : pollIntervalMs;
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
        try {
            await options.onChange(revision === undefined ? { channel: options.channel, reason } : { channel: options.channel, reason, revision });
            failures = 0;
        }
        catch {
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
    return new AppPushChannel(url, options.siteKey, createSocket, options.random);
}
