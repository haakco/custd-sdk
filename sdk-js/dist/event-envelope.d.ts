export type EventContext = {
    page?: {
        url?: string;
        path?: string;
        title?: string;
        referrer?: string;
    };
    /** Custd refuses an event without a known device type, such as `server`, `desktop` or `mobile`. */
    device: {
        type: string;
        os?: string;
        browser?: string;
    };
    locale?: string;
    timezone?: string;
    ip?: string;
    appVersion?: string;
    networkState?: "offline" | "online" | "unknown";
};
export type EventEnvelope = {
    eventUuid?: string;
    eventTypeSlug: string;
    schemaVersion: string;
    timestamp: string;
    sessionId?: string;
    anonymousId?: string;
    userUuid?: string | null;
    /**
     * Leave it out: Custd uses the credential's own company. A different company is refused.
     * The client's `actingCompanySlug` does not apply to events.
     */
    companySlug?: string;
    /**
     * The environment this event came from. One credential serves every
     * environment, so this is how a preview build, a staging deploy, or a local
     * machine declares itself without provisioning another credential. It is sent
     * as the reserved `custd.environment` label, not as a field of its own.
     */
    environment?: string;
    labels?: Record<string, string>;
    context: EventContext;
    payload: Record<string, unknown>;
};
export type PrepareEventMode = "producer" | "browser-cookieless";
export type PrepareEventOptions = {
    mode?: PrepareEventMode;
};
export declare function validateEvent(event: EventEnvelope): void;
/** Reserved envelope label carrying a declared environment. */
export declare const environmentLabelKey = "custd.environment";
/**
 * Checks a declared environment against the contract ingest applies, so a
 * rejected declaration fails locally instead of failing the event at the API.
 */
export declare function validateEnvironmentValue(value: string): void;
/**
 * Stamps the effective environment onto the envelope labels. An event-level
 * declaration wins over the client default, and a label the caller set is never
 * overwritten.
 */
export declare function applyEnvironmentLabel(event: EventEnvelope, clientEnvironment?: string): void;
export declare function validateBrowserEvent(event: EventEnvelope): void;
export declare function prepareEvent(event: EventEnvelope, options?: PrepareEventOptions): EventEnvelope;
/** Opaque per-event identity, including runtimes without Web Crypto. Not an authentication token. */
export declare function createEventId(): string;
export declare function randomUUID(): string;
