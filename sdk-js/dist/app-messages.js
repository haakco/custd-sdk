import { emptyAppNullLists } from "./response-lists.js";
import { requireBoolean, requireInteger, requireObjectList, requireRecord, requireString, } from "./response-validation.js";
const root = "/app/messages";
const context = "message archive response";
const maxMediaBytes = 10 * 1024 * 1024;
const thumbnailTypes = ["image/jpeg", "image/png"];
const originalTypes = [...thumbnailTypes, "application/pdf"];
function messagePath(messageUuid) {
    return `${root}/${encodeURIComponent(messageUuid)}`;
}
export class AppMessageClient {
    constructor(request, download) {
        this.request = request;
        this.download = download;
    }
    async session(options) {
        const data = requireRecord(await this.request("GET", `${root}/session`, undefined, options), context);
        requireString(data, "companySlug", context);
        requireString(data, "principalId", context);
        requireBoolean(data, "importAllowed", context);
        return data;
    }
    /** Read the signed-in archive owner's current connector status. */
    async getConnector(options) {
        return connectorStatus(await this.request("GET", `${root}/connector`, undefined, options));
    }
    /** Use a human tenant administrator token. The connector bearer is returned once. */
    async enrollConnector(options) {
        const data = requireRecord(await this.request("POST", `${root}/connector/enroll`, undefined, options), context);
        return { status: connectorStatus(data.status), bearerToken: requireString(data, "bearerToken", context) };
    }
    async controlConnector(request, options) {
        return connectorStatus(await this.request("POST", `${root}/connector/control`, request, options));
    }
    /** Verify a connector bearer and read its bound archive generation. */
    async connectorSession(options) {
        const data = requireRecord(await this.request("GET", `${root}/connector/session`, undefined, options), context);
        requireString(data, "companySlug", context);
        requireString(data, "principalId", context);
        requireBoolean(data, "importAllowed", context);
        requireInteger(data, "whatsappSourceGeneration", context);
        return data;
    }
    /** Use the connector bearer to report connection state and pending media. */
    async reportConnector(request, options) {
        return connectorStatus(await this.request("POST", `${root}/connector/report`, request, options));
    }
    /** Apply native message edits or revocations with the connector bearer. */
    async mutate(request, options) {
        const data = requireRecord(await this.request("POST", `${root}/mutations`, request, options), context);
        requireObjectList(data, "results", context);
        return data;
    }
    async import(request, options) {
        const data = requireRecord(await this.request("POST", `${root}/batch`, request, options), context);
        requireObjectList(data, "results", context);
        return data;
    }
    async search(request, options) {
        const path = `${root}/search`;
        const response = await this.request("POST", path, request, options);
        const data = requireRecord(emptyAppNullLists("POST", `/api/v1${path}`, response), context);
        requireObjectList(data, "messages", context);
        return data;
    }
    async get(messageUuid, options) {
        const path = messagePath(messageUuid);
        const response = await this.request("GET", path, undefined, options);
        const data = requireRecord(emptyAppNullLists("GET", `/api/v1${path}`, response), context);
        requireRecord(data.message, context);
        return data;
    }
    /** Read the conversation around one archived message, oldest first. */
    async context(request, options) {
        if (request.before && request.after) {
            throw new Error("custd: archive context takes before or after, not both");
        }
        if (request.limit !== undefined && (!Number.isInteger(request.limit) || request.limit < 1 || request.limit > 100)) {
            throw new Error("custd: archive context limit must be 1 to 100");
        }
        const params = new URLSearchParams();
        if (request.limit !== undefined)
            params.set("limit", String(request.limit));
        if (request.before)
            params.set("before", request.before);
        if (request.after)
            params.set("after", request.after);
        const path = `${messagePath(request.messageUuid)}/context`;
        const search = params.toString();
        const response = await this.request("GET", search ? `${path}?${search}` : path, undefined, options);
        const data = requireRecord(emptyAppNullLists("GET", `/api/v1${path}`, response), context);
        requireString(data, "anchorMessageUuid", context);
        requireObjectList(data, "messages", context);
        return data;
    }
    /** Read archive coverage with the owner's token or the owner's connector bearer. */
    async coverage(options) {
        const path = `${root}/coverage`;
        const response = await this.request("GET", path, undefined, options);
        const data = requireRecord(emptyAppNullLists("GET", `/api/v1${path}`, response), context);
        requireString(data, "status", context);
        requireString(data, "generatedAt", context);
        requireRecord(data.summary, context);
        requireRecord(data.attachments, context);
        connectorStatus(data.connector);
        requireObjectList(data, "chats", context);
        return data;
    }
    /** List the owner's people for the person search filter. */
    async people(request = {}, options) {
        if (request.limit !== undefined && (!Number.isInteger(request.limit) || request.limit < 1 || request.limit > 50)) {
            throw new Error("custd: archive people limit must be 1 to 50");
        }
        const params = new URLSearchParams();
        if (request.query)
            params.set("query", request.query);
        if (request.limit !== undefined)
            params.set("limit", String(request.limit));
        const path = `${root}/people`;
        const search = params.toString();
        const response = await this.request("GET", search ? `${path}?${search}` : path, undefined, options);
        const data = requireRecord(emptyAppNullLists("GET", `/api/v1${path}`, response), context);
        requireObjectList(data, "people", context);
        return data;
    }
    /** List the owner's conversations for the conversation search filter. */
    async chats(request = {}, options) {
        if (request.limit !== undefined && (!Number.isInteger(request.limit) || request.limit < 1 || request.limit > 50)) {
            throw new Error("custd: archive chats limit must be 1 to 50");
        }
        const params = new URLSearchParams();
        if (request.query)
            params.set("query", request.query);
        if (request.limit !== undefined)
            params.set("limit", String(request.limit));
        const path = `${root}/chats`;
        const search = params.toString();
        const response = await this.request("GET", search ? `${path}?${search}` : path, undefined, options);
        const data = requireRecord(emptyAppNullLists("GET", `/api/v1${path}`, response), context);
        requireObjectList(data, "chats", context);
        return data;
    }
    /** Record keyed sightings of messages from one source into the merge model. */
    async observe(request, options) {
        const path = `${root}/observations`;
        const response = await this.request("POST", path, request, options);
        const data = requireRecord(emptyAppNullLists("POST", `/api/v1${path}`, response), context);
        requireObjectList(data, "results", context);
        return data;
    }
    /** Record correspondent and group chat names seen on one source. */
    async recordContacts(request, options) {
        const data = requireRecord(await this.request("POST", `${root}/contacts`, request, options), context);
        requireInteger(data, "recordedNames", context);
        requireInteger(data, "linkedPeople", context);
        return data;
    }
    /** Import the owner's contact cards as people across every source. */
    async importAddressBook(request, options) {
        const data = requireRecord(await this.request("POST", `${root}/people/address-book`, request, options), context);
        for (const field of ["created", "updated", "merged", "conflicts", "linkedSenders"]) {
            requireInteger(data, field, context);
        }
        return data;
    }
    /** Record that each pair of addresses on one source account names the same correspondent or chat. */
    async linkAliases(request, options) {
        const path = `${root}/aliases`;
        const response = await this.request("POST", path, request, options);
        const data = requireRecord(emptyAppNullLists("POST", `/api/v1${path}`, response), context);
        requireObjectList(data, "results", context);
        return data;
    }
    async deleteSource(source, options) {
        const data = requireRecord(await this.request("DELETE", `${root}/sources/${encodeURIComponent(source)}`, undefined, options), context);
        requireString(data, "source", context);
        requireInteger(data, "deletedCount", context);
        return data;
    }
    async uploadMedia(upload, options) {
        if (upload.image.byteLength === 0 || upload.image.byteLength > maxMediaBytes) {
            throw new Error("custd: archive image must contain 1 byte to 10 MiB");
        }
        if (upload.sourceGeneration !== undefined &&
            (!Number.isSafeInteger(upload.sourceGeneration) || upload.sourceGeneration < 1)) {
            throw new Error("custd: archive source generation must be a positive safe integer");
        }
        const data = requireRecord(await this.request("PUT", `${messagePath(upload.messageUuid)}/media`, upload.image, options, upload.sourceGeneration === undefined
            ? undefined
            : { "X-Custd-Source-Generation": String(upload.sourceGeneration) }), context);
        requireString(data, "mediaUuid", context);
        requireString(data, "contentType", context);
        requireInteger(data, "byteCount", context);
        requireString(data, "ocrStatus", context);
        requireString(requireRecord(data.thumbnail, context), "status", context);
        return data;
    }
    /** Read one original attachment: a JPEG, PNG or PDF, as the server's content type says. */
    async downloadMedia(ref, options) {
        return this.downloadFile(mediaPath(ref), "archive attachment", originalTypes, options);
    }
    /** Read the verified thumbnail of one archive image; Custd answers not found until it exists. */
    async downloadThumbnail(ref, options) {
        return this.downloadFile(`${mediaPath(ref)}/thumbnail`, "archive thumbnail", thumbnailTypes, options);
    }
    async downloadFile(path, noun, allowed, options) {
        const response = await this.download(path, options);
        const contentType = allowed.find((type) => type === response.headers.get("content-type"));
        if (contentType === undefined || Number(response.headers.get("content-length")) > maxMediaBytes) {
            await response.body?.cancel();
            throw new Error(`custd: ${noun} must be ${allowed.join(", ")} and at most 10 MiB`);
        }
        const image = new Uint8Array(await response.arrayBuffer());
        if (image.byteLength === 0 || image.byteLength > maxMediaBytes) {
            throw new Error(`custd: ${noun} must contain 1 byte to 10 MiB`);
        }
        return { contentType, image };
    }
}
function mediaPath(ref) {
    return `${messagePath(ref.messageUuid)}/media/${encodeURIComponent(ref.mediaUuid)}`;
}
function connectorStatus(value) {
    const data = requireRecord(value, context);
    requireString(data, "state", context);
    return data;
}
