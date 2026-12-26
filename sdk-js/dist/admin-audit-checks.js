const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
// Only described fields reach the caller, so an event never carries a raw identity the server adds by mistake. The type
// check refuses a list that misses a described field.
const eventFields = {
    eventId: true,
    tenantSlug: true,
    actorKind: true,
    actorReference: true,
    actorDisplayName: true,
    actorRoles: true,
    action: true,
    resourceType: true,
    resourceId: true,
    outcome: true,
    correlationId: true,
    operationId: true,
    changes: true,
    details: true,
    network: true,
    domainHistory: true,
    createdAt: true,
    service: true,
    method: true,
    path: true,
    permission: true,
};
const packEventFields = {
    action: true,
    actorReference: true,
    actorDisplayName: true,
    resourceType: true,
    packKey: true,
    createdAt: true,
};
function described(event, fields) {
    return Object.fromEntries(Object.entries(event).filter(([name]) => name in fields));
}
export function describedAuditEvent(event) {
    if (!uuidPattern.test(event.eventId))
        throw new Error("custd: audit event response eventId must be a UUID");
    return described(event, eventFields);
}
export function describedAuditList(answer) {
    return { ...answer, events: answer.events.map(describedAuditEvent) };
}
export function describedReportingPackEvents(answer) {
    return { events: answer.events.map((event) => described(event, packEventFields)) };
}
