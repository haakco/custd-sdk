import type { MachineAccessArea } from "./shared-types.js";
/** Collector batch. */
export type CollectorBatch = {
    /** At least 1 item. */
    events: CollectorEvent[];
    /** The Site write key, when it is not the bearer token. Secret: never log it. */
    writeKey?: string;
};
/** Collector event. */
export type CollectorEvent = {
    eventUuid: string;
    eventTypeSlug: string;
    /** A registered version of the event type's schema. */
    schemaVersion: string;
    /** When the event happened, as an RFC 3339 time. */
    timestamp: string;
    /** Derived from the visitor when omitted. */
    anonymousId?: string;
    /** Where the event happened, checked against the event type's schema. */
    context?: Record<string, unknown>;
    /** At most 16 labels. */
    labels?: Record<string, string>;
    /** What happened, checked against the event type's schema. */
    payload?: Record<string, unknown>;
    /** Derived from the visitor when omitted. */
    sessionId?: string;
    userUuid?: string;
};
/** Event batch. */
export type EventBatch = {
    /** At least 1 item. */
    events: ProducerEvent[];
};
/** Event batch response. */
export type EventBatchResponse = {
    success: boolean;
    results: EventResult[];
};
/** Event batch result. */
export type EventResult = {
    eventUuid: string;
    success: boolean;
    status: number;
    error?: IngestProblem;
};
/** Field error. */
export type IngestFieldError = {
    field: string;
    code: string;
    message: string;
    subject?: string;
};
/** Frame. */
export type MobileErrorFrame = {
    filename: string;
    lineno: number;
    colno?: number;
    function?: string;
};
/** Ingest response. */
export type IngestResponse = {
    success: boolean;
    eventUuid: string;
};
/** Mobile error intake response. */
export type MobileErrorIntakeResponse = {
    eventId: string;
    accepted: boolean;
};
/** Mobile error report. */
export type MobileErrorPayload = {
    platform: MobileErrorPlatform;
    exceptionType: string;
    /** 1 to 24 items. */
    frames: MobileErrorFrame[];
    mode: MobileErrorMode;
    environment: string;
    correlationId?: string;
    eventId?: string;
    release?: string;
    userKeyHash?: string;
};
/** Mobile error report mode. */
export type MobileErrorMode = "handled" | "unhandled";
/** Mobile error report platform. */
export type MobileErrorPlatform = "javascript" | "react-native" | "ios" | "android";
/** Problem. */
export type IngestProblem = {
    type: string;
    title: string;
    status: number;
    retryability: IngestProblemRetryability;
    nextAction: IngestProblemNextAction;
    code?: string;
    detail?: string;
    fieldErrors?: IngestFieldError[];
    fields?: Record<string, string>;
    instance?: string;
    /** How many are allowed, on a problem that refuses a request for reaching a limit. */
    limit?: number;
    /** The setting that refused a machine caller, with the code machine_access_blocked. */
    machineAccess?: MachineAccessBlock;
    /** True when certainly nothing was changed. A 5xx without it is unclear. */
    nothingChanged?: boolean;
    /** When the same request is possible again, on a refusal that ends by itself. */
    retryAt?: string;
    traceId?: string;
    /** How many are in use, on a problem that refuses a request for reaching a limit. */
    used?: number;
};
/** Problem machine access. */
export type MachineAccessBlock = {
    area: MachineAccessArea;
    blockedBy: MachineAccessBlockedBy;
    companySlug: string;
    clientId: string;
};
/** Problem machine access blocked by. */
export type MachineAccessBlockedBy = "company" | "machine" | "support_automation";
/** Problem next action hint. */
export type IngestProblemNextAction = {
    action: IngestProblemNextActionKind;
    /** 1 to 16. */
    maxRetries?: number;
    /** 0 to 3600. */
    pollAfterSeconds?: number;
};
/** Problem next action hint action. */
export type IngestProblemNextActionKind = "none" | "poll" | "retry" | "rotate" | "escalate";
/** Problem retryability. */
export type IngestProblemRetryability = "none" | "bounded";
/** Producer event. */
export type ProducerEvent = {
    sessionId: string;
    anonymousId: string;
    /** Where the event happened, checked against the event type's schema. */
    context: Record<string, unknown>;
    /** What happened, checked against the event type's schema. */
    payload: Record<string, unknown>;
    eventUuid: string;
    eventTypeSlug: string;
    /** A registered version of the event type's schema. */
    schemaVersion: string;
    /** When the event happened, as an RFC 3339 time. */
    timestamp: string;
    /** Must be the credential's own company when sent. */
    companySlug?: string;
    /** At most 16 labels. */
    labels?: Record<string, string>;
    userUuid?: string;
};
/** Raw ingest response. */
export type RawIngestResult = {
    success: boolean;
    processed: number;
    failed: number;
};
