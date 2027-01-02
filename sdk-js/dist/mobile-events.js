var __classPrivateFieldSet = (this && this.__classPrivateFieldSet) || function (receiver, state, value, kind, f) {
    if (kind === "m") throw new TypeError("Private method is not writable");
    if (kind === "a" && !f) throw new TypeError("Private accessor was defined without a setter");
    if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot write private member to an object whose class did not declare it");
    return (kind === "a" ? f.call(receiver, value) : f ? f.value = value : state.set(receiver, value)), value;
};
var __classPrivateFieldGet = (this && this.__classPrivateFieldGet) || function (receiver, state, kind, f) {
    if (kind === "a" && !f) throw new TypeError("Private accessor was defined without a getter");
    if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot read private member from an object whose class did not declare it");
    return kind === "m" ? f : kind === "a" ? f.call(receiver) : f ? f.value : state.get(receiver);
};
var _AppEventTracker_instances, _AppEventTracker_config, _AppEventTracker_queue, _AppEventTracker_sessionId, _AppEventTracker_userUuid, _AppEventTracker_anonymousId, _AppEventTracker_loaded, _AppEventTracker_sending, _AppEventTracker_send, _AppEventTracker_load, _AppEventTracker_anonymous;
import { classifyBatchResults, readCollectorBatchResults, retryableCollectorStatuses } from "./collector-batch.js";
import { randomUUID } from "./event-envelope.js";
import { createMobileAsyncQueueStorage } from "./mobile-adapter.js";
import { createMobileEvent } from "./mobile-context.js";
import { AsyncEventQueue } from "./mobile-queue.js";
/** Events of one request; the collector refuses a larger batch than its own limit. */
const BATCH_SIZE = 50;
/**
 * Product events of a phone app: screens and named events, kept on the phone until Custd has them.
 * Call `flush` when the app comes to the front or the network returns (`createMobileFlushTriggers`).
 */
export class AppEventTracker {
    constructor(config) {
        _AppEventTracker_instances.add(this);
        _AppEventTracker_config.set(this, void 0);
        _AppEventTracker_queue.set(this, void 0);
        _AppEventTracker_sessionId.set(this, randomUUID());
        _AppEventTracker_userUuid.set(this, void 0);
        _AppEventTracker_anonymousId.set(this, void 0);
        _AppEventTracker_loaded.set(this, void 0);
        _AppEventTracker_sending.set(this, void 0);
        if (!config.mobileKey.startsWith("site_mk_")) {
            throw new Error("custd: the phone tracker needs the Site's mobile key (site_mk_...)");
        }
        __classPrivateFieldSet(this, _AppEventTracker_config, config, "f");
        __classPrivateFieldSet(this, _AppEventTracker_queue, new AsyncEventQueue(createMobileAsyncQueueStorage(config.storage, "custd.events"), config.maxQueueSize ?? 500), "f");
    }
    /** Names the signed-in person for the events that follow; call with nothing after sign-out. */
    identify(userUuid) {
        __classPrivateFieldSet(this, _AppEventTracker_userUuid, userUuid, "f");
    }
    /** A screen the person opened. It is a page view whose path is the screen's name. */
    screen(name) {
        return this.track("page-view", { path: `/${name}`, title: name });
    }
    /** Keeps one event to send. The event type must be one the Site accepts. */
    async track(eventTypeSlug, payload = {}, schemaVersion = "1.0.0") {
        await __classPrivateFieldGet(this, _AppEventTracker_instances, "m", _AppEventTracker_load).call(this);
        const subject = __classPrivateFieldGet(this, _AppEventTracker_userUuid, "f")
            ? { kind: "authenticated", userUuid: __classPrivateFieldGet(this, _AppEventTracker_userUuid, "f") }
            : { kind: "anonymous", anonymousId: await __classPrivateFieldGet(this, _AppEventTracker_instances, "m", _AppEventTracker_anonymous).call(this) };
        const format = Intl.DateTimeFormat().resolvedOptions();
        await __classPrivateFieldGet(this, _AppEventTracker_queue, "f").enqueue(createMobileEvent({
            eventUuid: randomUUID(),
            eventTypeSlug,
            schemaVersion,
            timestamp: new Date().toISOString(),
            sessionId: __classPrivateFieldGet(this, _AppEventTracker_sessionId, "f"),
            subject,
            context: {
                appVersion: __classPrivateFieldGet(this, _AppEventTracker_config, "f").appVersion,
                platform: __classPrivateFieldGet(this, _AppEventTracker_config, "f").platform,
                locale: __classPrivateFieldGet(this, _AppEventTracker_config, "f").locale ?? format.locale,
                timezone: __classPrivateFieldGet(this, _AppEventTracker_config, "f").timezone ?? format.timeZone,
                networkState: "unknown",
            },
            payload,
        }));
    }
    /** Sends what is waiting. Rejects, keeping the events, when Custd could not take them now. */
    flush() {
        __classPrivateFieldSet(this, _AppEventTracker_sending, __classPrivateFieldGet(this, _AppEventTracker_sending, "f") ?? __classPrivateFieldGet(this, _AppEventTracker_instances, "m", _AppEventTracker_send).call(this).finally(() => {
            __classPrivateFieldSet(this, _AppEventTracker_sending, undefined, "f");
        }), "f");
        return __classPrivateFieldGet(this, _AppEventTracker_sending, "f");
    }
}
_AppEventTracker_config = new WeakMap(), _AppEventTracker_queue = new WeakMap(), _AppEventTracker_sessionId = new WeakMap(), _AppEventTracker_userUuid = new WeakMap(), _AppEventTracker_anonymousId = new WeakMap(), _AppEventTracker_loaded = new WeakMap(), _AppEventTracker_sending = new WeakMap(), _AppEventTracker_instances = new WeakSet(), _AppEventTracker_send = async function _AppEventTracker_send() {
    await __classPrivateFieldGet(this, _AppEventTracker_instances, "m", _AppEventTracker_load).call(this);
    for (;;) {
        const events = await __classPrivateFieldGet(this, _AppEventTracker_queue, "f").peek(BATCH_SIZE);
        if (events.length === 0)
            return;
        const response = await (__classPrivateFieldGet(this, _AppEventTracker_config, "f").fetch ?? fetch)(`${__classPrivateFieldGet(this, _AppEventTracker_config, "f").baseUrl.replace(/\/+$/, "")}/api/v1/collect/events/batch`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-Custd-Mobile-Key": __classPrivateFieldGet(this, _AppEventTracker_config, "f").mobileKey },
            body: JSON.stringify({ events }),
        });
        if (!response.ok) {
            if (!retryableCollectorStatuses.has(response.status)) {
                // The key or the request is refused. Keeping the events would send them for ever.
                await __classPrivateFieldGet(this, _AppEventTracker_queue, "f").acknowledge(events.map((event) => event.eventUuid ?? ""));
            }
            throw new Error(`custd: the collector answered HTTP ${response.status}`);
        }
        const outcome = classifyBatchResults(events, await readCollectorBatchResults(response, events.length));
        const kept = new Set(outcome.retryable);
        await __classPrivateFieldGet(this, _AppEventTracker_queue, "f").acknowledge(events.filter((event) => !kept.has(event)).map((event) => event.eventUuid ?? ""));
        if (outcome.retryable.length > 0) {
            throw new Error(`custd: the collector could not take ${outcome.retryable.length} events yet`);
        }
    }
}, _AppEventTracker_load = function _AppEventTracker_load() {
    __classPrivateFieldSet(this, _AppEventTracker_loaded, __classPrivateFieldGet(this, _AppEventTracker_loaded, "f") ?? __classPrivateFieldGet(this, _AppEventTracker_queue, "f").load(), "f");
    return __classPrivateFieldGet(this, _AppEventTracker_loaded, "f");
}, _AppEventTracker_anonymous = function _AppEventTracker_anonymous() {
    __classPrivateFieldSet(this, _AppEventTracker_anonymousId, __classPrivateFieldGet(this, _AppEventTracker_anonymousId, "f") ?? (async () => {
        const stored = await __classPrivateFieldGet(this, _AppEventTracker_config, "f").storage.getItem("custd.anonymous-id");
        if (stored)
            return stored;
        const created = randomUUID();
        await __classPrivateFieldGet(this, _AppEventTracker_config, "f").storage.setItem("custd.anonymous-id", created);
        return created;
    })(), "f");
    return __classPrivateFieldGet(this, _AppEventTracker_anonymousId, "f");
};
