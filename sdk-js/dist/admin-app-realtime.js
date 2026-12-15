// App realtime live updates: the app server publishes channel revision changes
// and mints short-lived listen-only grants for its clients.
/** Health state of an app's realtime live updates. */
export const APP_REALTIME_STATES = {
    idle: "idle",
    live: "live",
    limited: "limited",
    unavailable: "unavailable",
};
/** Default timeout for `publishAppRealtimeChanges` so publishing never blocks an app write. */
export const APP_REALTIME_PUBLISH_DEFAULT_TIMEOUT_MS = 2000;
export function appRealtimePath(slug) {
    return `/app-realtime/${encodeURIComponent(slug)}`;
}
