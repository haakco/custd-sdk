// App realtime live updates: the app server publishes channel revision changes
// and mints short-lived listen-only grants for its clients.

/** Health state of an app's realtime live updates. */
export const APP_REALTIME_STATES = {
  idle: "idle",
  live: "live",
  limited: "limited",
  unavailable: "unavailable",
} as const;

export type AppRealtimeState = (typeof APP_REALTIME_STATES)[keyof typeof APP_REALTIME_STATES];

/** Default timeout for `publishAppRealtimeChanges` so publishing never blocks an app write. */
export const APP_REALTIME_PUBLISH_DEFAULT_TIMEOUT_MS = 2000;

/** One channel revision change published by the app server (`revision > 0`). */
export type AppRealtimeChange = {
  channel: string;
  revision: number;
};

/** 1 to 100 channel changes published together. */
export type AppRealtimePublishBatch = {
  changes: AppRealtimeChange[];
};

/** Number of changes accepted by the server (`202`). */
export type AppRealtimePublishResult = {
  accepted: number;
};

/** Request for a short-lived listen-only grant (1 to 16 channels, 60 to 900 seconds). */
export type AppRealtimeGrantRequest = {
  channels: string[];
  ttlSeconds: number;
};

/** Opaque listen-only grant handed to a browser or native client. */
export type AppRealtimeGrant = {
  token: string;
  /** RFC 3339 timestamp when the grant expires. */
  expiresAt: string;
};

/** Event counts over the last hour and last 24 hours. */
export type AppRealtimeWindowCounts = {
  lastHour: number;
  last24Hours: number;
};

/** Active publish, grant and subscription limits for an app environment. */
export type AppRealtimeLimits = {
  changesPerBatch: number;
  publishRatePerApp: number;
  publishBurstPerApp: number;
  publishRatePerTenant: number;
  grantRatePerApp: number;
  channelsPerGrant: number;
  minGrantTtlSeconds: number;
  maxGrantTtlSeconds: number;
  maxChannelSubscriptions: number;
};

/** Visible realtime live-update state for an app environment. */
export type AppRealtimeStatus = {
  state: AppRealtimeState;
  /** RFC 3339 timestamp of the last published change, omitted when never published. */
  lastPublishedAt?: string;
  accepted: AppRealtimeWindowCounts;
  rateLimited: AppRealtimeWindowCounts;
  refused: AppRealtimeWindowCounts;
  connections: number;
  subscriptions: number;
  limits: AppRealtimeLimits;
};

export function appRealtimePath(slug: string): string {
  return `/app-realtime/${encodeURIComponent(slug)}`;
}
