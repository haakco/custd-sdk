import { classifyBatchResults, readCollectorBatchResults, retryableCollectorStatuses } from "./collector-batch.js";
import { randomUUID } from "./event-envelope.js";
import { createMobileAsyncQueueStorage, type MobileKeyValueStorage } from "./mobile-adapter.js";
import { createMobileEvent, type MobilePlatform, type MobileSubject } from "./mobile-context.js";
import { AsyncEventQueue } from "./mobile-queue.js";

/** Events of one request; the collector refuses a larger batch than its own limit. */
const BATCH_SIZE = 50;

export type AppEventTrackerConfig = {
  /** The Custd API, such as `https://api.custd.com`. */
  baseUrl: string;
  /** The Site's mobile key (`site_mk_...`). It ships in the app and can only write. */
  mobileKey: string;
  /** Where waiting events and the anonymous ID are kept, such as AsyncStorage. */
  storage: MobileKeyValueStorage;
  platform: MobilePlatform;
  appVersion: string;
  locale?: string;
  timezone?: string;
  /** Default 500. The oldest events are dropped first. */
  maxQueueSize?: number;
  fetch?: typeof fetch;
};

/**
 * Product events of a phone app: screens and named events, kept on the phone until Custd has them.
 * Call `flush` when the app comes to the front or the network returns (`createMobileFlushTriggers`).
 */
export class AppEventTracker {
  readonly #config: AppEventTrackerConfig;
  readonly #queue: AsyncEventQueue;
  readonly #sessionId = randomUUID();
  #userUuid: string | undefined;
  #anonymousId: Promise<string> | undefined;
  #loaded: Promise<void> | undefined;
  #sending: Promise<void> | undefined;

  constructor(config: AppEventTrackerConfig) {
    if (!config.mobileKey.startsWith("site_mk_")) {
      throw new Error("custd: the phone tracker needs the Site's mobile key (site_mk_...)");
    }
    this.#config = config;
    this.#queue = new AsyncEventQueue(
      createMobileAsyncQueueStorage(config.storage, "custd.events"),
      config.maxQueueSize ?? 500,
    );
  }

  /** Names the signed-in person for the events that follow; call with nothing after sign-out. */
  identify(userUuid?: string): void {
    this.#userUuid = userUuid;
  }

  /** A screen the person opened. It is a page view whose path is the screen's name. */
  screen(name: string): Promise<void> {
    return this.track("page-view", { path: `/${name}`, title: name });
  }

  /** Keeps one event to send. The event type must be one the Site accepts. */
  async track(eventTypeSlug: string, payload: Record<string, unknown> = {}, schemaVersion = "1.0.0"): Promise<void> {
    await this.#load();
    const subject: MobileSubject = this.#userUuid
      ? { kind: "authenticated", userUuid: this.#userUuid }
      : { kind: "anonymous", anonymousId: await this.#anonymous() };
    const format = Intl.DateTimeFormat().resolvedOptions();
    await this.#queue.enqueue(
      createMobileEvent({
        eventUuid: randomUUID(),
        eventTypeSlug,
        schemaVersion,
        timestamp: new Date().toISOString(),
        sessionId: this.#sessionId,
        subject,
        context: {
          appVersion: this.#config.appVersion,
          platform: this.#config.platform,
          locale: this.#config.locale ?? format.locale,
          timezone: this.#config.timezone ?? format.timeZone,
          networkState: "unknown",
        },
        payload,
      }),
    );
  }

  /** Sends what is waiting. Rejects, keeping the events, when Custd could not take them now. */
  flush(): Promise<void> {
    this.#sending ??= this.#send().finally(() => {
      this.#sending = undefined;
    });
    return this.#sending;
  }

  async #send(): Promise<void> {
    await this.#load();
    for (;;) {
      const events = await this.#queue.peek(BATCH_SIZE);
      if (events.length === 0) return;
      const response = await (this.#config.fetch ?? fetch)(
        `${this.#config.baseUrl.replace(/\/+$/, "")}/api/v1/collect/events/batch`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Custd-Mobile-Key": this.#config.mobileKey },
          body: JSON.stringify({ events }),
        },
      );
      if (!response.ok) {
        if (!retryableCollectorStatuses.has(response.status)) {
          // The key or the request is refused. Keeping the events would send them for ever.
          await this.#queue.acknowledge(events.map((event) => event.eventUuid ?? ""));
        }
        throw new Error(`custd: the collector answered HTTP ${response.status}`);
      }
      const outcome = classifyBatchResults(events, await readCollectorBatchResults(response, events.length));
      const kept = new Set(outcome.retryable);
      await this.#queue.acknowledge(events.filter((event) => !kept.has(event)).map((event) => event.eventUuid ?? ""));
      if (outcome.retryable.length > 0) {
        throw new Error(`custd: the collector could not take ${outcome.retryable.length} events yet`);
      }
    }
  }

  #load(): Promise<void> {
    this.#loaded ??= this.#queue.load();
    return this.#loaded;
  }

  #anonymous(): Promise<string> {
    this.#anonymousId ??= (async () => {
      const stored = await this.#config.storage.getItem("custd.anonymous-id");
      if (stored) return stored;
      const created = randomUUID();
      await this.#config.storage.setItem("custd.anonymous-id", created);
      return created;
    })();
    return this.#anonymousId;
  }
}
