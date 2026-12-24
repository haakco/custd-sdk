import { responseDownloadStream } from "./download-stream.js";
/** Support API problem codes returned by support-api. */
export const SUPPORT_ERROR_CODES = {
    NOT_ENABLED: "support_not_enabled",
    NOT_FOUND: "not_found",
    TICKET_CLOSED: "ticket_closed",
    TICKET_CHANGED: "ticket_changed",
    TOO_MANY_OPEN_TICKETS: "too_many_open_tickets",
    TOO_MANY_MESSAGES: "too_many_messages",
    KEY_REUSED: "key_reused",
    FILE_TYPE_REFUSED: "file_type_refused",
    FILE_TOO_LARGE: "file_too_large",
    REPLY_ALREADY_SENT: "reply_already_sent",
    FILES_TOO_LARGE: "files_too_large",
    TAG_NAME_TAKEN: "tag_name_taken",
    TOO_MANY_TAGS: "too_many_tags",
    SAVED_REPLY_TITLE_TAKEN: "saved_reply_title_taken",
    TOO_MANY_SAVED_REPLIES: "too_many_saved_replies",
    TICKET_NOT_WAITING: "ticket_not_waiting",
    TICKET_MERGED: "ticket_merged",
    DIFFERENT_CUSTOMER: "different_customer",
    HOLDS_MERGED_TICKETS: "holds_merged_tickets",
    UNAVAILABLE: "unavailable",
};
/** Typed error returned by the Support Desk SDK carrying problem code and availability status. */
export class SupportError extends Error {
    constructor(params) {
        const detail = params.detail || params.problem?.detail || params.problem?.title || "support request failed";
        super(`custd support: ${detail} [code=${params.code}]`);
        this.name = "SupportError";
        this.status = params.status;
        this.code = params.code;
        this.detail = detail;
        this.traceId = params.traceId ?? params.problem?.traceId ?? "";
        this.retryAfterSeconds = params.retryAfterSeconds;
        this.problem = params.problem;
        this.currentLastSequence = params.currentLastSequence;
        this.newerMessages = params.newerMessages;
        this.cause = params.cause;
    }
    /** True when support-api could not be reached or answered with 5xx / `unavailable`. */
    get unavailable() {
        return this.status === null || this.status >= 500 || this.code === SUPPORT_ERROR_CODES.UNAVAILABLE;
    }
}
/** Returns true when err is a SupportError reporting an unavailable support service. */
export function isSupportUnavailableError(err) {
    return err instanceof SupportError && err.unavailable;
}
/**
 * Decodes a verified Custd sign-in JWT into a Support account and acting user, refusing any
 * token whose environment claim is missing or does not match `expectedEnvironmentUuid`.
 */
export function supportActorFromSignInToken(token, expectedEnvironmentUuid) {
    const expectedEnv = expectedEnvironmentUuid.trim();
    if (!expectedEnv) {
        throw new Error("custd support: expectedEnvironmentUuid is required");
    }
    const claims = decodeJwtPayload(token);
    const tokenEnv = firstStringClaim(claims, ["env_id", "environment_id", "environmentId"]);
    if (!tokenEnv) {
        throw new Error("custd support: sign-in token is missing environment claim");
    }
    if (tokenEnv.toLowerCase() !== expectedEnv.toLowerCase()) {
        throw new Error(`custd support: sign-in token environment "${tokenEnv}" does not match expected environment "${expectedEnv}"`);
    }
    const accountId = firstStringClaim(claims, [
        "org_id",
        "organisation_id",
        "organization_id",
        "orgId",
        "organisationId",
    ]);
    if (!accountId) {
        throw new Error("custd support: sign-in token is missing organisation/account claim");
    }
    const userId = firstStringClaim(claims, ["user_id", "sub", "userId"]);
    if (!userId) {
        throw new Error("custd support: sign-in token is missing user claim");
    }
    const accountName = firstStringClaim(claims, [
        "org_name",
        "organisation_name",
        "organization_name",
        "orgName",
        "organisationName",
    ]);
    const userName = firstStringClaim(claims, ["name", "display_name", "preferred_username"]);
    const email = firstStringClaim(claims, ["email"]);
    const emailVerified = firstBoolClaim(claims, ["email_verified", "emailVerified"]);
    return {
        account: {
            id: accountId,
            ...(accountName ? { name: accountName } : {}),
        },
        user: {
            id: userId,
            ...(userName ? { name: userName } : {}),
            ...(email ? { email } : {}),
            emailVerified,
        },
    };
}
/** Client-server Support Desk client scoped to a single project environment UUID. */
export class SupportEnvironmentClient {
    constructor(send, environmentUuid) {
        this.send = send;
        this.environmentUuid = environmentUuid;
    }
    envPath(suffix) {
        const env = this.environmentUuid.trim();
        if (!env) {
            throw new Error("custd support: environmentUuid is required");
        }
        return `/support/environments/${encodeURIComponent(env)}${suffix}`;
    }
    openTicket(request, options) {
        return supportJson(this.send, "POST", this.envPath("/tickets"), request, options);
    }
    listTickets(query, options) {
        const accountId = query.accountId.trim();
        if (!accountId) {
            throw new Error("custd support: accountId is required");
        }
        const qs = buildQuery({
            accountId,
            userId: query.userId,
            status: query.status,
            limit: query.limit,
            cursor: query.cursor,
        });
        return supportJson(this.send, "GET", `${this.envPath("/tickets")}${qs}`, undefined, options);
    }
    getTicket(ticketUuid, accountId, options) {
        const qs = buildQuery({ accountId: requireId(accountId, "accountId"), userId: options?.userId });
        return supportJson(this.send, "GET", `${this.envPath(`/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}`)}${qs}`, undefined, options);
    }
    listMessages(ticketUuid, accountId, options) {
        const qs = buildQuery({ accountId: requireId(accountId, "accountId"), userId: options?.userId });
        return supportJson(this.send, "GET", `${this.envPath(`/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/messages`)}${qs}`, undefined, options);
    }
    addMessage(ticketUuid, request, options) {
        return supportJson(this.send, "POST", this.envPath(`/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/messages`), request, options);
    }
    resolveTicket(ticketUuid, request, options) {
        return supportJson(this.send, "POST", this.envPath(`/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/resolve`), request, options);
    }
    async markRead(ticketUuid, request, options) {
        await supportVoid(this.send, "PUT", this.envPath(`/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/read`), request, options);
    }
    uploadAttachment(accountId, filename, data, options) {
        const acc = requireId(accountId, "accountId");
        const name = requireId(filename, "filename");
        const { boundary, payload } = buildMultipartAttachment(acc, name, data);
        return supportJson(this.send, "POST", this.envPath("/attachments"), payload, options, {
            "Content-Type": `multipart/form-data; boundary=${boundary}`,
        });
    }
    createAttachmentLink(attachmentUuid, request, options) {
        return supportJson(this.send, "POST", this.envPath(`/attachments/${encodeURIComponent(requireId(attachmentUuid, "attachmentUuid"))}/link`), request, options);
    }
    async exportAccount(accountId, options) {
        const response = await supportExchange(this.send, "GET", this.envPath(`/accounts/${encodeURIComponent(requireId(accountId, "accountId"))}/export`), undefined, options, { Accept: "application/zip" });
        return new Uint8Array(await response.arrayBuffer());
    }
    eraseAccount(accountId, options) {
        return supportJson(this.send, "DELETE", this.envPath(`/accounts/${encodeURIComponent(requireId(accountId, "accountId"))}`), undefined, options);
    }
    anonymiseRequester(requesterId, options) {
        return supportJson(this.send, "POST", this.envPath(`/requesters/${encodeURIComponent(requireId(requesterId, "requesterId"))}/anonymise`), undefined, options);
    }
}
/** Staff and administrator Support Desk client, plus factory for environment-scoped clients. */
export class SupportClient {
    constructor(send) {
        this.send = send;
    }
    /** Returns a client-server Support client keyed to one project environment UUID. */
    environment(environmentUuid) {
        return new SupportEnvironmentClient(this.send, environmentUuid);
    }
    listDesks(options) {
        return supportJson(this.send, "GET", "/support/desks", undefined, options);
    }
    createDesk(request, options) {
        return supportJson(this.send, "POST", "/support/desks", request, options);
    }
    listQueue(query, options) {
        const qs = buildQuery({
            view: query?.view,
            status: query?.status,
            deskUuid: query?.deskUuid,
            environmentUuid: query?.environmentUuid,
            mailboxUuid: query?.mailboxUuid,
            source: query?.source,
            q: query?.query,
            errorUuid: query?.errorUuid,
            tag: query?.tag,
            mergeFor: query?.mergeFor,
            limit: query?.limit,
            cursor: query?.cursor,
        });
        return supportJson(this.send, "GET", `/support/queue${qs}`, undefined, options);
    }
    /** Everyone in the company a ticket can be assigned to. */
    listStaff(options) {
        return supportJson(this.send, "GET", "/support/staff", undefined, options);
    }
    getQueueSummary(options) {
        return supportJson(this.send, "GET", "/support/queue/summary", undefined, options);
    }
    /** A short-lived grant for `watchChannel`, to hear when the company's tickets change. */
    createQueueLiveGrant(options) {
        return supportJson(this.send, "POST", "/support/queue/live-grant", undefined, options);
    }
    getDeskSettings(deskUuid, options) {
        return supportJson(this.send, "GET", `${deskPath(deskUuid)}/settings`, undefined, options);
    }
    updateDeskSettings(deskUuid, request, options) {
        return supportJson(this.send, "PUT", `${deskPath(deskUuid)}/settings`, request, options);
    }
    getDeskStatus(deskUuid, options) {
        return supportJson(this.send, "GET", `${deskPath(deskUuid)}/status`, undefined, options);
    }
    /** Lists who can get emails about new and unassigned tickets, and whether each person does. */
    listTicketEmailStaff(options) {
        return supportJson(this.send, "GET", "/support/ticket-emails/staff", undefined, options);
    }
    /** Turns emails about new and unassigned tickets on or off for one person. */
    setTicketEmailStaff(userUuid, enabled, options) {
        return supportJson(this.send, "PUT", `/support/ticket-emails/staff/${encodeURIComponent(requireId(userUuid, "userUuid"))}`, { enabled }, options);
    }
    listMailboxes(deskUuid, options) {
        return supportJson(this.send, "GET", `${deskPath(deskUuid)}/mailboxes`, undefined, options);
    }
    createMailbox(deskUuid, request, options) {
        return supportJson(this.send, "POST", `${deskPath(deskUuid)}/mailboxes`, request, options);
    }
    updateMailbox(deskUuid, mailboxUuid, request, options) {
        return supportJson(this.send, "PATCH", `${deskPath(deskUuid)}/mailboxes/${encodeURIComponent(requireId(mailboxUuid, "mailboxUuid"))}`, request, options);
    }
    listDeskEnvironments(deskUuid, options) {
        return supportJson(this.send, "GET", `${deskPath(deskUuid)}/environments`, undefined, options);
    }
    connectDeskEnvironment(deskUuid, environmentUuid, request, options) {
        return supportJson(this.send, "PUT", `${deskPath(deskUuid)}/environments/${encodeURIComponent(requireId(environmentUuid, "environmentUuid"))}`, request ?? {}, options);
    }
    async disconnectDeskEnvironment(deskUuid, environmentUuid, options) {
        await supportVoid(this.send, "DELETE", `${deskPath(deskUuid)}/environments/${encodeURIComponent(requireId(environmentUuid, "environmentUuid"))}`, undefined, options);
    }
    addMailboxSource(deskUuid, mailboxUuid, request, options) {
        return supportJson(this.send, "POST", `${deskPath(deskUuid)}/mailboxes/${encodeURIComponent(requireId(mailboxUuid, "mailboxUuid"))}/sources`, request ?? {}, options);
    }
    async deleteMailboxSource(deskUuid, sourceUuid, options) {
        await supportVoid(this.send, "DELETE", `${deskPath(deskUuid)}/sources/${encodeURIComponent(requireId(sourceUuid, "sourceUuid"))}`, undefined, options);
    }
    testMailboxSource(deskUuid, sourceUuid, request, options) {
        return supportJson(this.send, "POST", `${deskPath(deskUuid)}/sources/${encodeURIComponent(requireId(sourceUuid, "sourceUuid"))}/test`, request, options);
    }
    openHeldMailboxMail(deskUuid, sourceUuid, options) {
        return supportJson(this.send, "POST", `${deskPath(deskUuid)}/sources/${encodeURIComponent(requireId(sourceUuid, "sourceUuid"))}/open-held`, undefined, options);
    }
    openStaffTicket(deskUuid, request, options) {
        return supportJson(this.send, "POST", `${deskPath(deskUuid)}/staff/tickets`, request, options);
    }
    getStaffTicket(deskUuid, ticketUuid, options) {
        return supportJson(this.send, "GET", `${deskPath(deskUuid)}/staff/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}`, undefined, options);
    }
    replyStaffTicket(deskUuid, ticketUuid, request, options) {
        return supportJson(this.send, "POST", `${deskPath(deskUuid)}/staff/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/replies`, request, options);
    }
    addStaffNote(deskUuid, ticketUuid, request, options) {
        return supportJson(this.send, "POST", `${deskPath(deskUuid)}/staff/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/notes`, request, options);
    }
    assignTicket(deskUuid, ticketUuid, request, options) {
        return supportJson(this.send, "PUT", `${deskPath(deskUuid)}/staff/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/assignee`, request, options);
    }
    resolveStaffTicket(deskUuid, ticketUuid, options) {
        return supportJson(this.send, "POST", `${deskPath(deskUuid)}/staff/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/resolve`, undefined, options);
    }
    /** Opens a resolved ticket again, such as one resolved by mistake. */
    reopenStaffTicket(deskUuid, ticketUuid, options) {
        return supportJson(this.send, "POST", `${deskPath(deskUuid)}/staff/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/reopen`, undefined, options);
    }
    /** Sends a public reply after a few seconds. Until then `cancelScheduledReply` takes it back. */
    scheduleStaffReply(deskUuid, ticketUuid, request, options) {
        return supportJson(this.send, "POST", `${deskPath(deskUuid)}/staff/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/scheduled-replies`, request, options);
    }
    /** Takes back a reply that has not been sent and returns its words. */
    cancelScheduledReply(deskUuid, ticketUuid, scheduledReplyUuid, options) {
        return supportJson(this.send, "DELETE", `${deskPath(deskUuid)}/staff/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/scheduled-replies/${encodeURIComponent(requireId(scheduledReplyUuid, "scheduledReplyUuid"))}`, undefined, options);
    }
    saveDraft(deskUuid, ticketUuid, request, options) {
        return supportJson(this.send, "PUT", `${deskPath(deskUuid)}/staff/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/draft`, request, options);
    }
    async deleteDraft(deskUuid, ticketUuid, kind, options) {
        const qs = buildQuery({ kind });
        await supportVoid(this.send, "DELETE", `${deskPath(deskUuid)}/staff/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/draft${qs}`, undefined, options);
    }
    listTags(deskUuid, options) {
        return supportJson(this.send, "GET", `${deskPath(deskUuid)}/tags`, undefined, options);
    }
    /** Renames a tag on every ticket that has it. */
    renameTag(deskUuid, tagUuid, request, options) {
        return supportJson(this.send, "PATCH", tagPath(deskUuid, tagUuid), request, options);
    }
    /** Takes a tag off every ticket and removes it. */
    async deleteTag(deskUuid, tagUuid, options) {
        await supportVoid(this.send, "DELETE", tagPath(deskUuid, tagUuid), undefined, options);
    }
    changeTicketTags(deskUuid, ticketUuid, request, options) {
        return supportJson(this.send, "POST", `${staffTicketPath(deskUuid, ticketUuid)}/tags`, request, options);
    }
    listSavedReplies(deskUuid, options) {
        return supportJson(this.send, "GET", `${deskPath(deskUuid)}/saved-replies`, undefined, options);
    }
    createSavedReply(deskUuid, request, options) {
        return supportJson(this.send, "POST", `${deskPath(deskUuid)}/saved-replies`, request, options);
    }
    updateSavedReply(deskUuid, savedReplyUuid, request, options) {
        return supportJson(this.send, "PATCH", savedReplyPath(deskUuid, savedReplyUuid), request, options);
    }
    /** Removes a saved reply. Messages sent with it stay. */
    async deleteSavedReply(deskUuid, savedReplyUuid, options) {
        await supportVoid(this.send, "DELETE", savedReplyPath(deskUuid, savedReplyUuid), undefined, options);
    }
    /** Marks a ticket urgent or normal. The customer is not told. */
    setTicketPriority(deskUuid, ticketUuid, request, options) {
        return supportJson(this.send, "PUT", `${staffTicketPath(deskUuid, ticketUuid)}/priority`, request, options);
    }
    /** Takes a waiting ticket out of sight until a time, or until the customer writes. */
    snoozeTicket(deskUuid, ticketUuid, request, options) {
        return supportJson(this.send, "PUT", `${staffTicketPath(deskUuid, ticketUuid)}/snooze`, request, options);
    }
    /** Brings a snoozed ticket back now. */
    wakeTicket(deskUuid, ticketUuid, options) {
        return supportJson(this.send, "DELETE", `${staffTicketPath(deskUuid, ticketUuid)}/snooze`, undefined, options);
    }
    /** Resolves this ticket and sends everything that arrives for it later to the ticket that is kept. */
    mergeTicket(deskUuid, ticketUuid, request, options) {
        return supportJson(this.send, "POST", `${staffTicketPath(deskUuid, ticketUuid)}/merge`, request, options);
    }
    /** Undoes a merge. Messages that already reached the kept ticket stay there. */
    unmergeTicket(deskUuid, ticketUuid, options) {
        return supportJson(this.send, "POST", `${staffTicketPath(deskUuid, ticketUuid)}/unmerge`, undefined, options);
    }
    retryDelivery(deskUuid, deliveryUuid, options) {
        return supportJson(this.send, "POST", `${deskPath(deskUuid)}/staff/deliveries/${encodeURIComponent(requireId(deliveryUuid, "deliveryUuid"))}/retry`, undefined, options);
    }
    addStaffTicketLink(deskUuid, ticketUuid, request, options) {
        return supportJson(this.send, "POST", `${deskPath(deskUuid)}/staff/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/links`, request, options);
    }
    async deleteStaffTicketLink(deskUuid, ticketUuid, linkUuid, options) {
        await supportVoid(this.send, "DELETE", `${deskPath(deskUuid)}/staff/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/links/${encodeURIComponent(requireId(linkUuid, "linkUuid"))}`, undefined, options);
    }
    moveTicketMailbox(deskUuid, ticketUuid, request, options) {
        return supportJson(this.send, "PUT", `${deskPath(deskUuid)}/staff/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/mailbox`, request, options);
    }
    linkTicketAccount(deskUuid, ticketUuid, request, options) {
        return supportJson(this.send, "PUT", `${deskPath(deskUuid)}/staff/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}/account`, request, options);
    }
    uploadStaffAttachment(deskUuid, filename, data, options) {
        const name = requireId(filename, "filename");
        const { boundary, payload } = buildMultipartAttachment(undefined, name, data);
        return supportJson(this.send, "POST", `${deskPath(deskUuid)}/staff/attachments`, payload, options, { "Content-Type": `multipart/form-data; boundary=${boundary}` });
    }
    createStaffAttachmentLink(deskUuid, attachmentUuid, request, options) {
        return supportJson(this.send, "POST", `${deskPath(deskUuid)}/staff/attachments/${encodeURIComponent(requireId(attachmentUuid, "attachmentUuid"))}/link`, request, options);
    }
    searchRequesters(deskUuid, email, options) {
        const qs = buildQuery({ email });
        return supportJson(this.send, "GET", `${deskPath(deskUuid)}/staff/requesters${qs}`, undefined, options);
    }
    anonymiseStaffRequester(deskUuid, requesterUuid, options) {
        return supportJson(this.send, "POST", `${deskPath(deskUuid)}/staff/requesters/${encodeURIComponent(requireId(requesterUuid, "requesterUuid"))}/anonymise`, undefined, options);
    }
    eraseStaffAccount(deskUuid, accountUuid, options) {
        return supportJson(this.send, "DELETE", `${deskPath(deskUuid)}/staff/accounts/${encodeURIComponent(requireId(accountUuid, "accountUuid"))}`, undefined, options);
    }
    async downloadAttachmentByToken(token, options) {
        const response = await supportExchange(this.send, "GET", `/support/downloads/${encodeURIComponent(requireId(token, "token"))}`, undefined, options);
        return new Uint8Array(await response.arrayBuffer());
    }
    createExport(deskUuid, options) {
        return supportJson(this.send, "POST", `${deskPath(deskUuid)}/exports`, undefined, options);
    }
    getExport(deskUuid, exportUuid, options) {
        return supportJson(this.send, "GET", exportPath(deskUuid, exportUuid), undefined, options);
    }
    /** Streams the zip archive of a ready desk export. Reading the body to its end checks it arrived whole. */
    async downloadExport(deskUuid, exportUuid, options) {
        const path = `${exportPath(deskUuid, exportUuid)}?download=true`;
        const response = await supportExchange(this.send, "GET", path, undefined, options, { Accept: "application/zip" });
        return responseDownloadStream(response, "support export download");
    }
}
function deskPath(deskUuid) {
    return `/support/desks/${encodeURIComponent(requireId(deskUuid, "deskUuid"))}`;
}
function staffTicketPath(deskUuid, ticketUuid) {
    return `${deskPath(deskUuid)}/staff/tickets/${encodeURIComponent(requireId(ticketUuid, "ticketUuid"))}`;
}
function tagPath(deskUuid, tagUuid) {
    return `${deskPath(deskUuid)}/tags/${encodeURIComponent(requireId(tagUuid, "tagUuid"))}`;
}
function savedReplyPath(deskUuid, savedReplyUuid) {
    return `${deskPath(deskUuid)}/saved-replies/${encodeURIComponent(requireId(savedReplyUuid, "savedReplyUuid"))}`;
}
function exportPath(deskUuid, exportUuid) {
    return `${deskPath(deskUuid)}/exports/${encodeURIComponent(requireId(exportUuid, "exportUuid"))}`;
}
function requireId(value, label) {
    const trimmed = value.trim();
    if (!trimmed) {
        throw new Error(`custd support: ${label} is required`);
    }
    return trimmed;
}
function buildQuery(params) {
    const search = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
        if (v === undefined)
            continue;
        const text = String(v).trim();
        if (!text)
            continue;
        search.set(k, text);
    }
    const encoded = search.toString();
    return encoded ? `?${encoded}` : "";
}
async function supportExchange(send, method, path, body, options, headers) {
    let response;
    try {
        response = await send(method, path, body, options, headers);
    }
    catch (err) {
        throw new SupportError({
            status: null,
            code: SUPPORT_ERROR_CODES.UNAVAILABLE,
            detail: err instanceof Error ? err.message : "support service unavailable",
            cause: err,
        });
    }
    if (response.ok) {
        return response;
    }
    throw await toSupportError(response);
}
async function supportJson(send, method, path, body, options, headers) {
    const response = await supportExchange(send, method, path, body, options, headers);
    return (await response.json());
}
async function supportVoid(send, method, path, body, options, headers) {
    await supportExchange(send, method, path, body, options, headers);
}
async function toSupportError(response) {
    const text = await response.text();
    const retryRaw = response.headers.get("Retry-After");
    const retryParsed = retryRaw ? Number.parseInt(retryRaw, 10) : Number.NaN;
    const retryAfterSeconds = Number.isFinite(retryParsed) && retryParsed > 0 ? retryParsed : undefined;
    let parsed;
    try {
        const obj = text.trim() ? JSON.parse(text) : undefined;
        if (obj && typeof obj === "object" && !Array.isArray(obj)) {
            parsed = obj;
        }
    }
    catch {
        parsed = undefined;
    }
    const code = typeof parsed?.code === "string" && parsed.code.trim()
        ? parsed.code.trim()
        : response.status >= 500
            ? SUPPORT_ERROR_CODES.UNAVAILABLE
            : "request_failed";
    const detail = typeof parsed?.detail === "string" && parsed.detail.trim()
        ? parsed.detail.trim()
        : typeof parsed?.title === "string" && parsed.title.trim()
            ? parsed.title.trim()
            : `HTTP ${response.status}`;
    const traceId = typeof parsed?.traceId === "string" ? parsed.traceId : "";
    const currentLastSequence = typeof parsed?.currentLastSequence === "number" ? parsed.currentLastSequence : undefined;
    const newerMessages = Array.isArray(parsed?.newerMessages)
        ? parsed.newerMessages
        : undefined;
    return new SupportError({
        status: response.status,
        code,
        detail,
        traceId,
        retryAfterSeconds,
        problem: parsed,
        currentLastSequence,
        newerMessages,
    });
}
function buildMultipartAttachment(accountId, filename, data) {
    const boundary = `custd-support-${Date.now().toString(16)}`;
    const enc = new TextEncoder();
    const safeName = filename.replace(/["\r\n]/g, "_");
    const accountPart = accountId
        ? `--${boundary}\r\nContent-Disposition: form-data; name="accountId"\r\n\r\n${accountId}\r\n`
        : "";
    const head = enc.encode(accountPart +
        `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="file"; filename="${safeName}"\r\n` +
        `Content-Type: application/octet-stream\r\n\r\n`);
    const tail = enc.encode(`\r\n--${boundary}--\r\n`);
    const payload = new Uint8Array(head.length + data.length + tail.length);
    payload.set(head, 0);
    payload.set(data, head.length);
    payload.set(tail, head.length + data.length);
    return { boundary, payload };
}
function decodeJwtPayload(raw) {
    let trimmed = raw.trim();
    if (/^bearer\s+/i.test(trimmed)) {
        trimmed = trimmed.replace(/^bearer\s+/i, "").trim();
    }
    const parts = trimmed.split(".");
    if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
        throw new Error("custd support: sign-in token must be a compact JWT");
    }
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const jsonText = decodeBase64Utf8(padded);
    let parsed;
    try {
        parsed = JSON.parse(jsonText);
    }
    catch {
        throw new Error("custd support: sign-in token payload must be valid JSON");
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("custd support: sign-in token payload must be a JSON object");
    }
    return parsed;
}
function decodeBase64Utf8(b64) {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
}
function firstStringClaim(claims, keys) {
    for (const key of keys) {
        const val = claims[key];
        if (typeof val === "string" && val.trim()) {
            return val.trim();
        }
    }
    return "";
}
function firstBoolClaim(claims, keys) {
    for (const key of keys) {
        const val = claims[key];
        if (typeof val === "boolean") {
            return val;
        }
    }
    return false;
}
