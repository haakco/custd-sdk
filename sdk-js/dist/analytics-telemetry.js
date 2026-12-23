// Telemetry query contracts: traces, logs, service dependencies, runtime health, incident context
// and saved queries. The operations live on `analytics`.
//
// The service names its search request fields in Go's spelling (`TraceID`, `MinDurationMS`), so the
// functions below map each camelCase request onto the wire names and omit what the caller left out.
// JSON drops an undefined field, so an omitted filter never reaches the service, which would
// refuse an empty string as a time.
export function traceFilterWire(request) {
    return {
        ServiceName: request.serviceName,
        HTTPRoute: request.httpRoute,
        MinDurationMS: request.minDurationMs,
        ErrorsOnly: request.errorsOnly,
        From: request.from,
        To: request.to,
        Limit: request.limit,
        Cursor: request.cursor,
    };
}
export function logFilterWire(request) {
    return {
        ServiceName: request.serviceName,
        Severity: request.severity,
        TraceID: request.traceId,
        Route: request.route,
        Contains: request.contains,
        From: request.from,
        To: request.to,
        Limit: request.limit,
        Cursor: request.cursor,
    };
}
export function logContextWire(request) {
    return {
        ServiceName: request.serviceName,
        TraceID: request.traceId,
        Anchor: request.anchor,
        Window: request.windowNanoseconds,
        Limit: request.limit,
    };
}
export function incidentWire(request) {
    return {
        TraceID: request.traceId,
        IssueUUID: request.issueUuid,
        SiteUUID: request.siteUuid,
        Service: request.service,
        Route: request.route,
        From: request.from,
        To: request.to,
    };
}
export function telemetryPath(path, query) {
    const params = new URLSearchParams();
    for (const [name, value] of Object.entries(query)) {
        if (value !== undefined && value !== "")
            params.set(name, String(value));
    }
    const encoded = params.toString();
    return encoded ? `/telemetry/${path}?${encoded}` : `/telemetry/${path}`;
}
