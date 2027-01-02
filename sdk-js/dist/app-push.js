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
/** The server is temporarily unavailable or hit a connection/hello timeout limit. */
const CLOSE_TRY_AGAIN_LATER = 1013;
/** The grant expired or the connection reached its maximum lifetime; fetch fresh grants and reconnect. */
const CLOSE_EXPIRED = 4001;
/** Quick retries after a 1008 close (each with a fresh grant) before retrying slowly. */
const MAX_REFUSED_RETRIES = 3;
/** The wait between tries once the quick retries are used up: a random time in this range. */
const MIN_REFUSED_RETRY_MS = 2 * 60000;
const MAX_REFUSED_RETRY_MS = 5 * 60000;
/** How long a subscribed connection must stay open before its earlier failures are forgotten. */
const STABLE_CONNECTION_MS = 10000;
/** How long a grant request, or a new connection until the server's `ready`, may take. */
const ANSWER_TIMEOUT_MS = 15000;
/** Rolling window matching realtime-api's default subscribe/renew attempt budget (2 * 32 per minute). */
const SUBSCRIBE_WINDOW_MS = 60000;
const DEFAULT_MAX_SUBSCRIBES_PER_MINUTE = 64;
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
        this.heartbeatMs = 0;
        this.listeningNetwork = false;
        this.maxSubscriptions = Number.POSITIVE_INFINITY;
        this.attemptTimestamps = [];
        this.rateLimitedUntil = 0;
        this.rateLimitRetries = 0;
        this.paceFireAt = 0;
        this.connectingGrant = false;
        this.nextName = 0;
        this.onOffline = () => {
            for (const entry of this.entries.values())
                entry.events.pushed(false);
            const socket = this.socket;
            if (socket) {
                this.closed(socket, CLOSE_TRY_AGAIN_LATER);
                socket.close();
            }
        };
        this.onOnline = () => {
            if (this.entries.size === 0 || this.socket || this.ready)
                return;
            this.clearRetry();
            this.retries = 0;
            this.connect();
        };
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
            hasPlace: false,
            limitedUntil: 0,
            active: true,
        };
        // Only limited channels were left, so the reconnect was waiting for them.
        if (this.limitedForMs() > 0)
            this.clearRetry();
        this.entries.set(entry.name, entry);
        if (this.refused) {
            this.refused = false;
            this.refusedRetries = 0;
            this.retries = 0;
        }
        if (this.refusedRetries > MAX_REFUSED_RETRIES) {
            // The new channel's grant may be accepted, so try it now. Another refusal waits minutes again.
            this.refusedRetries = MAX_REFUSED_RETRIES;
            this.clearRetry();
        }
        if (this.ready)
            this.fillPlaces();
        else
            this.connect();
        this.ensureNetworkListeners();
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
        else if (this.ready)
            this.fillPlaces();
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
        this.readyTimer = setTimeout(() => {
            this.closed(socket, CLOSE_TRY_AGAIN_LATER);
            socket.close();
        }, ANSWER_TIMEOUT_MS);
        socket.onopen = () => {
            if (this.socket !== socket)
                return;
            this.sendFrame(helloFrame);
        };
        socket.onmessage = (event) => {
            if (this.socket !== socket)
                return;
            this.receive(event.data);
        };
        socket.onclose = (event) => this.closed(socket, event.code);
        socket.onerror = () => undefined;
    }
    disconnect() {
        this.clearRetry();
        this.clearStableTimer();
        this.clearReadyTimer();
        this.clearHeartbeatTimers();
        this.clearPaceTimer();
        this.removeNetworkListeners();
        this.connectingGrant = false;
        const socket = this.socket;
        this.socket = undefined;
        this.helloEntry = undefined;
        this.ready = false;
        this.heartbeatMs = 0;
        this.refused = false;
        this.refusedRetries = 0;
        this.forceFreshHello = false;
        this.retries = 0;
        this.resetRateLimitState();
        if (socket) {
            this.detachSocketHandlers(socket);
            socket.close(1000, "no watched channels");
        }
    }
    receive(data) {
        const frame = parseFrame(data);
        if (!frame)
            return;
        if (this.ready && this.heartbeatMs > 0)
            this.armIdlePing();
        if (frame.type === "pong")
            return;
        if (frame.type === "ready") {
            this.ready = true;
            this.forceFreshHello = false;
            this.clearReadyTimer();
            this.heartbeatMs =
                typeof frame.heartbeatSeconds === "number" && frame.heartbeatSeconds > 0 ? frame.heartbeatSeconds * 1000 : 0;
            if (this.heartbeatMs > 0)
                this.armIdlePing();
            this.maxSubscriptions =
                typeof frame.maxSubscriptions === "number" && frame.maxSubscriptions > 0
                    ? frame.maxSubscriptions
                    : Number.POSITIVE_INFINITY;
            this.resetRateLimitState();
            this.clearPaceTimer();
            for (const entry of this.entries.values())
                entry.hasPlace = false;
            this.fillPlaces();
            return;
        }
        if (frame.type === "refused" && frame.code === "rate_limited") {
            const entry = typeof frame.subscription === "string" ? this.entries.get(frame.subscription) : undefined;
            this.handleRateLimited(entry);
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
            this.startStableTimer();
            this.rateLimitRetries = 0;
            if (entry.grant && grantRemainingMs(entry.grant) > 0) {
                entry.grantRetries = 0;
            }
            entry.events.pushed(true);
            entry.events.changed({ reason: "subscribed", revision });
            this.scheduleRenew(entry);
        }
        else if (frame.type === "channel.changed") {
            entry.events.changed({ reason: "pushed", revision });
        }
        else if (frame.type === "refused" && frame.code === "duplicate_subscription") {
            entry.events.pushed(true);
            this.scheduleRenew(entry);
        }
        else if (frame.type === "refused" && frame.code === "subscription_limit") {
            // The grant is good, and another channel would be refused as well: only waiting helps.
            this.clearRenewTimer(entry);
            entry.hasPlace = false;
            entry.limitedUntil = Date.now() + this.slowRetryDelay();
            entry.events.pushed(false);
            this.scheduleLimitedRetry(entry);
        }
        else if (frame.type === "refused") {
            this.clearRenewTimer(entry);
            entry.grant = undefined;
            entry.events.pushed(false);
            if (frame.code === "grant_expired") {
                // The grant ran out or is clock-skewed: back off before fetching a fresh grant and subscribing again.
                this.scheduleExpiredGrantRetry(entry);
            }
            else {
                this.scheduleGrantRetry(entry);
            }
        }
    }
    /** Subscribes waiting channels while the connection has places and budget; the rest keep polling. */
    fillPlaces() {
        let used = [...this.entries.values()].filter((entry) => entry.hasPlace).length;
        for (const entry of this.entries.values()) {
            if (entry.hasPlace || entry.grantRetryTimer !== undefined)
                continue;
            if (entry.limitedUntil > Date.now()) {
                entry.events.pushed(false);
                this.scheduleLimitedRetry(entry);
            }
            else if (used < this.maxSubscriptions) {
                const delay = this.nextAttemptDelayMs();
                if (delay > 0) {
                    entry.events.pushed(false);
                    this.schedulePaceRetry(delay);
                    continue;
                }
                used += 1;
                entry.hasPlace = true;
                void this.subscribeChannel(entry);
            }
            else {
                entry.events.pushed(false);
            }
        }
    }
    async subscribeChannel(entry, forceFresh = false) {
        this.clearGrantRetryTimer(entry);
        const socket = this.socket;
        const grant = await this.ensureGrant(entry, forceFresh);
        // A newer connection subscribes the channel itself.
        if (!entry.active || !this.ready || this.socket !== socket)
            return;
        if (!grant) {
            entry.events.pushed(false);
            this.scheduleGrantRetry(entry);
            return;
        }
        const delay = this.consumeAttemptDelayMs();
        if (delay > 0) {
            entry.hasPlace = false;
            entry.events.pushed(false);
            this.schedulePaceRetry(delay);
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
        const preDelay = this.nextAttemptDelayMs();
        if (preDelay > 0) {
            this.scheduleRenewDelay(entry, preDelay);
            return;
        }
        const socket = this.socket;
        const grant = await this.ensureGrant(entry, true);
        if (!entry.active || !this.ready || this.socket !== socket)
            return;
        if (!grant) {
            if (!entry.grant || grantRemainingMs(entry.grant) <= 0)
                entry.events.pushed(false);
            // Keep polling/retrying grant fetch before expiry; if it expires, `grant_expired` also recovers.
            this.scheduleRenewRetry(entry);
            return;
        }
        if (grantRemainingMs(grant) > 0) {
            entry.grantRetries = 0;
        }
        const delay = this.consumeAttemptDelayMs();
        if (delay > 0) {
            this.scheduleRenewDelay(entry, delay);
            return;
        }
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
        const promise = withinTime(ANSWER_TIMEOUT_MS, () => entry.target.getGrant())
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
        let delay;
        if (remaining <= 0) {
            delay = this.boundedBackoffDelay(entry.grantRetries);
            entry.grantRetries += 1;
        }
        else {
            delay = Math.floor(remaining * GRANT_RENEW_FRACTION);
        }
        entry.renewTimer = setTimeout(() => {
            entry.renewTimer = undefined;
            void this.renewChannel(entry);
        }, delay);
    }
    scheduleExpiredGrantRetry(entry) {
        this.clearGrantRetryTimer(entry);
        if (!entry.active || !this.ready)
            return;
        const delay = this.boundedBackoffDelay(entry.grantRetries);
        entry.grantRetries += 1;
        entry.grantRetryTimer = setTimeout(() => {
            entry.grantRetryTimer = undefined;
            if (entry.active && this.ready)
                void this.subscribeChannel(entry, true);
        }, delay);
    }
    scheduleRenewDelay(entry, delay) {
        this.clearRenewTimer(entry);
        if (!entry.active || !this.ready)
            return;
        entry.renewTimer = setTimeout(() => {
            entry.renewTimer = undefined;
            void this.renewChannel(entry);
        }, delay);
    }
    /** Backs off on rate_limited without closing the socket, dropping active channels, or discarding grants. */
    handleRateLimited(entry) {
        const delay = this.boundedBackoffDelay(this.rateLimitRetries);
        this.rateLimitRetries += 1;
        this.rateLimitedUntil = Math.max(this.rateLimitedUntil, Date.now() + delay);
        if (entry) {
            this.clearRenewTimer(entry);
            entry.hasPlace = false;
            entry.events.pushed(false);
        }
        this.clearPaceTimer();
        this.schedulePaceRetry(this.rateLimitedUntil - Date.now());
    }
    subscribeBudget() {
        return Number.isFinite(this.maxSubscriptions)
            ? Math.max(1, this.maxSubscriptions * 2)
            : DEFAULT_MAX_SUBSCRIBES_PER_MINUTE;
    }
    nextAttemptDelayMs() {
        const now = Date.now();
        this.pruneAttemptTimestamps(now);
        let delay = Math.max(0, this.rateLimitedUntil - now);
        if (this.attemptTimestamps.length >= this.subscribeBudget()) {
            const oldest = this.attemptTimestamps[0];
            delay = Math.max(delay, oldest + SUBSCRIBE_WINDOW_MS - now);
        }
        return delay;
    }
    consumeAttemptDelayMs() {
        const delay = this.nextAttemptDelayMs();
        if (delay > 0)
            return delay;
        this.attemptTimestamps.push(Date.now());
        return 0;
    }
    pruneAttemptTimestamps(now) {
        const cutoff = now - SUBSCRIBE_WINDOW_MS;
        while (this.attemptTimestamps.length > 0 && this.attemptTimestamps[0] <= cutoff) {
            this.attemptTimestamps.shift();
        }
    }
    schedulePaceRetry(delay) {
        if (!this.ready || this.entries.size === 0)
            return;
        const waitMs = Math.max(0, delay);
        const fireAt = Date.now() + waitMs;
        if (this.paceTimer !== undefined && this.paceFireAt <= fireAt)
            return;
        this.clearPaceTimer();
        this.paceFireAt = fireAt;
        this.paceTimer = setTimeout(() => {
            this.paceTimer = undefined;
            this.paceFireAt = 0;
            if (this.ready)
                this.fillPlaces();
        }, waitMs);
    }
    clearPaceTimer() {
        if (this.paceTimer !== undefined)
            clearTimeout(this.paceTimer);
        this.paceTimer = undefined;
        this.paceFireAt = 0;
    }
    resetRateLimitState() {
        this.attemptTimestamps = [];
        this.rateLimitedUntil = 0;
        this.rateLimitRetries = 0;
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
    /** Gives the channel's place to a waiting one and asks for it again, with a new grant, later. */
    scheduleGrantRetry(entry) {
        this.clearGrantRetryTimer(entry);
        if (!entry.active || !this.ready)
            return;
        entry.grant = undefined;
        entry.hasPlace = false;
        this.schedulePlaceRetry(entry, this.jitteredDelay(entry.grantRetries));
        entry.grantRetries += 1;
        this.fillPlaces();
    }
    scheduleLimitedRetry(entry) {
        this.schedulePlaceRetry(entry, entry.limitedUntil - Date.now());
    }
    schedulePlaceRetry(entry, delay) {
        entry.grantRetryTimer = setTimeout(() => {
            entry.grantRetryTimer = undefined;
            if (this.ready)
                this.fillPlaces();
        }, delay);
    }
    closed(socket, code) {
        if (this.socket !== socket)
            return;
        this.detachSocketHandlers(socket);
        const helloEntry = this.helloEntry;
        this.socket = undefined;
        this.helloEntry = undefined;
        this.ready = false;
        this.clearStableTimer();
        this.clearReadyTimer();
        this.clearHeartbeatTimers();
        this.clearPaceTimer();
        this.heartbeatMs = 0;
        this.resetRateLimitState();
        for (const entry of this.entries.values()) {
            this.clearChannelTimers(entry);
            entry.events.pushed(false);
        }
        if (code === CLOSE_REFUSED) {
            this.invalidateAllGrants(helloEntry);
            this.forceFreshHello = true;
            this.refusedRetries += 1;
        }
        else if (code === CLOSE_EXPIRED) {
            this.invalidateAllGrants(helloEntry);
            this.forceFreshHello = true;
        }
        else if (code === CLOSE_TRY_AGAIN_LATER) {
            // Transient capacity or hello-timeout close: reconnect with jittered backoff without permanent refusal.
        }
        this.scheduleReconnect();
    }
    scheduleReconnect() {
        if (this.entries.size === 0 || this.retryTimer)
            return;
        const delay = this.reconnectDelay();
        this.retries += 1;
        this.retryTimer = setTimeout(() => {
            this.retryTimer = undefined;
            this.connect();
        }, delay);
    }
    reconnectDelay() {
        const delay = this.refusedRetries <= MAX_REFUSED_RETRIES ? this.jitteredDelay(this.retries) : this.slowRetryDelay();
        return Math.max(delay, this.limitedForMs());
    }
    slowRetryDelay() {
        return MIN_REFUSED_RETRY_MS + Math.floor(this.random() * (MAX_REFUSED_RETRY_MS - MIN_REFUSED_RETRY_MS));
    }
    /** How long no channel may subscribe; the server closes a connection without subscriptions. */
    limitedForMs() {
        if (this.entries.size === 0)
            return 0;
        return Math.min(...[...this.entries.values()].map((entry) => entry.limitedUntil)) - Date.now();
    }
    /**
     * Forgets earlier failures only once a subscribed connection has stayed open. A server that
     * accepts a connection and then closes it would otherwise be retried at full speed for ever.
     */
    startStableTimer() {
        if (this.stableTimer !== undefined)
            return;
        this.stableTimer = setTimeout(() => {
            this.stableTimer = undefined;
            this.retries = 0;
            this.refusedRetries = 0;
        }, STABLE_CONNECTION_MS);
    }
    clearStableTimer() {
        if (this.stableTimer !== undefined)
            clearTimeout(this.stableTimer);
        this.stableTimer = undefined;
    }
    clearReadyTimer() {
        if (this.readyTimer !== undefined)
            clearTimeout(this.readyTimer);
        this.readyTimer = undefined;
    }
    armIdlePing() {
        this.clearHeartbeatTimers();
        const socket = this.socket;
        if (!socket || !this.ready || this.heartbeatMs <= 0)
            return;
        this.idleTimer = setTimeout(() => {
            this.idleTimer = undefined;
            if (this.socket !== socket || !this.ready)
                return;
            this.pongTimer = setTimeout(() => {
                this.pongTimer = undefined;
                if (this.socket !== socket)
                    return;
                this.closed(socket, CLOSE_TRY_AGAIN_LATER);
                socket.close();
            }, ANSWER_TIMEOUT_MS);
            this.sendFrame({ type: "ping" });
        }, this.heartbeatMs);
    }
    clearHeartbeatTimers() {
        if (this.idleTimer !== undefined)
            clearTimeout(this.idleTimer);
        if (this.pongTimer !== undefined)
            clearTimeout(this.pongTimer);
        this.idleTimer = undefined;
        this.pongTimer = undefined;
    }
    ensureNetworkListeners() {
        if (this.listeningNetwork || typeof window === "undefined" || typeof window.addEventListener !== "function")
            return;
        window.addEventListener("offline", this.onOffline);
        window.addEventListener("online", this.onOnline);
        this.listeningNetwork = true;
    }
    removeNetworkListeners() {
        if (!this.listeningNetwork)
            return;
        window.removeEventListener("offline", this.onOffline);
        window.removeEventListener("online", this.onOnline);
        this.listeningNetwork = false;
    }
    boundedBackoffDelay(attempt) {
        return Math.min(MIN_RETRY_MS * 2 ** Math.min(attempt, 30), MAX_RETRY_MS);
    }
    jitteredDelay(attempt) {
        // Full jitter, between 0 and the capped exponential delay, so clients dropped together do
        // not return together.
        return Math.floor(this.random() * this.boundedBackoffDelay(attempt));
    }
    detachSocketHandlers(socket) {
        socket.onopen = null;
        socket.onmessage = null;
        socket.onclose = null;
        socket.onerror = null;
    }
    invalidateAllGrants(helloEntry) {
        if (helloEntry)
            helloEntry.grant = undefined;
        for (const entry of this.entries.values()) {
            entry.grant = undefined;
        }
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
/** Runs the work and rejects when it throws, fails or takes too long. */
export function withinTime(limitMs, work) {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`custd: no answer after ${limitMs} ms`)), limitMs);
        new Promise((settle) => settle(work())).then(resolve, reject).finally(() => clearTimeout(timer));
    });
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
