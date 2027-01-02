import { type MobileKeyValueStorage } from "./mobile-adapter.js";
import { type MobilePlatform } from "./mobile-context.js";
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
export declare class AppEventTracker {
    #private;
    constructor(config: AppEventTrackerConfig);
    /** Names the signed-in person for the events that follow; call with nothing after sign-out. */
    identify(userUuid?: string): void;
    /** A screen the person opened. It is a page view whose path is the screen's name. */
    screen(name: string): Promise<void>;
    /** Keeps one event to send. The event type must be one the Site accepts. */
    track(eventTypeSlug: string, payload?: Record<string, unknown>, schemaVersion?: string): Promise<void>;
    /** Sends what is waiting. Rejects, keeping the events, when Custd could not take them now. */
    flush(): Promise<void>;
}
