export const APP_REALTIME_PATH = "/api/v1/realtime";
const OPEN = 1;
const MIN_RETRY_MS = 1000;
const MAX_RETRY_MS = 30000;
/** Renew grants at 80% of their remaining lifetime so live subscriptions never hit expiry. */
const GRANT_RENEW_FRACTION = 0.8;
/** Minimum remaining lifetime required before reusing a cached grant on reconnect. */
const GRANT_REUSE_MARGIN_MS = 1000;
/** The server refused the hello or the frame (e.g. expired or revoked grant). */
const CLOSE_REFUSED = 1008;
/** Bounded retries after a 1008 close (with fresh grant fetch) before permanently giving up. */
const MAX_REFUSED_RETRIES = 3;
export class AppPushChannel {
    constructor(url, createSocket, random = Math.random) {
        this.url = url;
        this.createSocket = createSocket;
        this.random = random;
        this.entries = new Map();
        this.ready = false;
        this.refused = false;
        this.refusedRetries = 0;
        this.forceFreshHello = false;
        this.retries = 0;
        this.connectingGrant = false;
        this.nextName = 0;
    }
    /**
     * Starts pushing changes for one app realtime channel using a short-lived grant; the returned
     * function stops it and closes the socket when no watches remain.
     */
    watchChannel(target, events) {
        this.nextName += 1;
        const entry = {
            name: `c${this.nextName}`,
            target,
            events,
            grantRetries: 0,
            active: true,
        };
        this.entries.set(entry.name, entry);
        if (this.refused) {
            this.refused = false;
            this.refusedRetries = 0;
            this.retries = 0;
        }
        if (this.ready)
            void this.subscribeChannel(entry);
        else
            this.connect();
        return () => this.unwatch(entry);
    }
    unwatch(entry) {
        if (!this.entries.delete(entry.name))
            return;
        entry.active = false;
        this.clearChannelTimers(entry);
        if (this.ready)
            this.sendFrame({ type: "unsubscribe", subscription: entry.name });
        if (this.entries.size === 0)
            this.disconnect();
    }
    connect() {
        if (this.socket || this.retryTimer || this.refused || this.entries.size === 0 || this.connectingGrant)
            return;
        this.connectingGrant = true;
        void this.acquireHelloGrant().then((picked) => {
            this.connectingGrant = false;
            if (this.entries.size === 0 || this.socket || this.refused)
                return;
            if (!picked) {
                for (const entry of this.entries.values())
                    entry.events.pushed(false);
                this.scheduleReconnect();
                return;
            }
            if (!picked.entry.active) {
                this.connect();
                return;
            }
            this.helloEntry = picked.entry;
            this.openSocket({ type: "hello", mode: "app", grant: picked.grant.token });
        });
    }
    async acquireHelloGrant() {
        const forceFresh = this.forceFreshHello;
        const tried = new Set();
        while (!this.refused && !this.socket && this.entries.size > 0) {
            const candidate = this.orderedEntries().find((entry) => entry.active && !tried.has(entry.name));
            if (!candidate)
                return undefined;
            tried.add(candidate.name);
            this.lastSeedName = candidate.name;
            const grant = await this.ensureGrant(candidate, forceFresh);
            if (this.refused || this.socket || this.entries.size === 0)
                return undefined;
            if (grant && candidate.active) {
                return { entry: candidate, grant };
            }
        }
        return undefined;
    }
    openSocket(helloFrame) {
        let socket;
        try {
            socket = this.createSocket(this.url);
        }
        catch {
            this.refused = true;
            for (const entry of this.entries.values())
                entry.events.pushed(false);
            return;
        }
        this.socket = socket;
        socket.onopen = () => this.sendFrame(helloFrame);
        socket.onmessage = (event) => this.receive(event.data);
        socket.onclose = (event) => this.closed(socket, event.code);
        socket.onerror = () => undefined;
    }
    disconnect() {
        this.clearRetry();
        this.connectingGrant = false;
        const socket = this.socket;
        this.socket = undefined;
        this.helloEntry = undefined;
        this.ready = false;
        this.refused = false;
        this.refusedRetries = 0;
        this.forceFreshHello = false;
        this.retries = 0;
        socket?.close(1000, "no watched channels");
    }
    receive(data) {
        const frame = parseFrame(data);
        if (!frame)
            return;
        if (frame.type === "ready") {
            this.ready = true;
            this.retries = 0;
            this.refusedRetries = 0;
            this.forceFreshHello = false;
            for (const entry of this.entries.values()) {
                void this.subscribeChannel(entry);
            }
            return;
        }
        const entry = typeof frame.subscription === "string" ? this.entries.get(frame.subscription) : undefined;
        if (!entry)
            return;
        this.receiveChannelFrame(entry, frame);
    }
    receiveChannelFrame(entry, frame) {
        const revision = typeof frame.revision === "number" ? frame.revision : undefined;
        if (frame.type === "subscribed") {
            entry.grantRetries = 0;
            entry.events.pushed(true);
            entry.events.changed({ reason: "subscribed", revision });
            this.scheduleRenew(entry);
        }
        else if (frame.type === "channel.changed") {
            entry.events.changed({ reason: "pushed", revision });
        }
        else if (frame.type === "refused") {
            this.clearRenewTimer(entry);
            entry.grant = undefined;
            if (frame.code === "grant_expired") {
                // The grant ran out without a renew: fetch a fresh grant and subscribe again.
                entry.events.pushed(false);
                void this.subscribeChannel(entry, true);
            }
            else {
                entry.events.pushed(false);
                this.scheduleGrantRetry(entry);
            }
        }
    }
    async subscribeChannel(entry, forceFresh = false) {
        this.clearGrantRetryTimer(entry);
        const grant = await this.ensureGrant(entry, forceFresh);
        if (!entry.active || !this.ready)
            return;
        if (!grant) {
            entry.events.pushed(false);
            this.scheduleGrantRetry(entry);
            return;
        }
        this.sendFrame({
            type: "subscribe",
            subscription: entry.name,
            channel: entry.target.channel,
            grant: grant.token,
        });
    }
    async renewChannel(entry) {
        if (!entry.active || !this.ready)
            return;
        const grant = await this.ensureGrant(entry, true);
        if (!entry.active || !this.ready)
            return;
        if (!grant) {
            // Keep polling/retrying grant fetch before expiry; if it expires, `grant_expired` also recovers.
            this.scheduleRenewRetry(entry);
            return;
        }
        entry.grantRetries = 0;
        this.sendFrame({
            type: "renew",
            grant: grant.token,
        });
        this.scheduleRenew(entry);
    }
    ensureGrant(entry, forceFresh) {
        if (!forceFresh && entry.grant && grantRemainingMs(entry.grant) > GRANT_REUSE_MARGIN_MS) {
            return Promise.resolve(entry.grant);
        }
        if (entry.grantInFlight)
            return entry.grantInFlight;
        const promise = entry.target
            .getGrant()
            .then((grant) => {
            if (entry.active)
                entry.grant = grant;
            return grant;
        })
            .catch(() => undefined)
            .finally(() => {
            if (entry.grantInFlight === promise)
                entry.grantInFlight = undefined;
        });
        entry.grantInFlight = promise;
        return promise;
    }
    scheduleRenew(entry) {
        this.clearRenewTimer(entry);
        if (!entry.active || !entry.grant)
            return;
        const remaining = grantRemainingMs(entry.grant);
        const delay = remaining <= 0 ? 0 : Math.floor(remaining * GRANT_RENEW_FRACTION);
        entry.renewTimer = setTimeout(() => {
            entry.renewTimer = undefined;
            void this.renewChannel(entry);
        }, delay);
    }
    scheduleRenewRetry(entry) {
        this.clearRenewTimer(entry);
        if (!entry.active || !this.ready)
            return;
        const delay = this.jitteredDelay(entry.grantRetries);
        entry.grantRetries += 1;
        entry.renewTimer = setTimeout(() => {
            entry.renewTimer = undefined;
            void this.renewChannel(entry);
        }, delay);
    }
    scheduleGrantRetry(entry) {
        this.clearGrantRetryTimer(entry);
        if (!entry.active || !this.ready)
            return;
        const delay = this.jitteredDelay(entry.grantRetries);
        entry.grantRetries += 1;
        entry.grantRetryTimer = setTimeout(() => {
            entry.grantRetryTimer = undefined;
            if (entry.active && this.ready)
                void this.subscribeChannel(entry, true);
        }, delay);
    }
    closed(socket, code) {
        if (this.socket !== socket)
            return;
        const helloEntry = this.helloEntry;
        this.socket = undefined;
        this.helloEntry = undefined;
        this.ready = false;
        for (const entry of this.entries.values()) {
            this.clearChannelTimers(entry);
            entry.events.pushed(false);
        }
        if (code === CLOSE_REFUSED) {
            if (helloEntry)
                helloEntry.grant = undefined;
            for (const entry of this.entries.values()) {
                entry.grant = undefined;
            }
            this.forceFreshHello = true;
            this.refusedRetries += 1;
            if (this.refusedRetries > MAX_REFUSED_RETRIES) {
                this.refused = true;
                return;
            }
        }
        this.scheduleReconnect();
    }
    scheduleReconnect() {
        if (this.entries.size === 0 || this.retryTimer)
            return;
        const delay = this.jitteredDelay(this.retries);
        this.retries += 1;
        this.retryTimer = setTimeout(() => {
            this.retryTimer = undefined;
            this.connect();
        }, delay);
    }
    jitteredDelay(attempt) {
        // Full jitter, between 0 and the capped exponential delay, so clients dropped together do
        // not return together.
        return Math.floor(this.random() * Math.min(MIN_RETRY_MS * 2 ** attempt, MAX_RETRY_MS));
    }
    clearRetry() {
        if (this.retryTimer !== undefined)
            clearTimeout(this.retryTimer);
        this.retryTimer = undefined;
    }
    clearRenewTimer(entry) {
        if (entry.renewTimer !== undefined)
            clearTimeout(entry.renewTimer);
        entry.renewTimer = undefined;
    }
    clearGrantRetryTimer(entry) {
        if (entry.grantRetryTimer !== undefined)
            clearTimeout(entry.grantRetryTimer);
        entry.grantRetryTimer = undefined;
    }
    clearChannelTimers(entry) {
        this.clearRenewTimer(entry);
        this.clearGrantRetryTimer(entry);
    }
    orderedEntries() {
        const list = [...this.entries.values()];
        if (list.length <= 1 || this.lastSeedName === undefined)
            return list;
        const idx = list.findIndex((entry) => entry.name === this.lastSeedName);
        if (idx === -1)
            return list;
        const start = (idx + 1) % list.length;
        return [...list.slice(start), ...list.slice(0, start)];
    }
    sendFrame(frame) {
        if (this.socket?.readyState === OPEN)
            this.socket.send(JSON.stringify(frame));
    }
}
/** The realtime URL for an API origin: the same host, over ws(s). */
export function appRealtimeUrl(apiBaseUrl) {
    const url = new URL(`${apiBaseUrl.replace(/\/+$/, "")}${APP_REALTIME_PATH}`);
    url.protocol = url.protocol === "http:" ? "ws:" : "wss:";
    return url.toString();
}
/** The global WebSocket as a factory, or undefined where there is none. */
export function globalWebSocketFactory() {
    const WebSocketClass = globalThis.WebSocket;
    return WebSocketClass ? (url) => new WebSocketClass(url) : undefined;
}
function parseFrame(data) {
    if (typeof data !== "string")
        return undefined;
    try {
        const frame = JSON.parse(data);
        return typeof frame === "object" && frame !== null ? frame : undefined;
    }
    catch {
        return undefined;
    }
}
function grantRemainingMs(grant) {
    const expiresAtMs = Date.parse(grant.expiresAt);
    if (Number.isNaN(expiresAtMs))
        return 0;
    return expiresAtMs - Date.now();
}
