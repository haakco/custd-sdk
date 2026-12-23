// Telemetry query contracts: traces, logs, service dependencies, runtime health, incident context
// and saved queries. The operations live on `analytics`.
export function telemetryPath(path, query) {
    const params = new URLSearchParams();
    for (const [name, value] of Object.entries(query)) {
        if (value !== undefined && value !== "")
            params.set(name, String(value));
    }
    const encoded = params.toString();
    return encoded ? `/telemetry/${path}?${encoded}` : `/telemetry/${path}`;
}
