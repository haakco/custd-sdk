import { optionalString, requireBoolean, requireObjectList, requireRecord, requireString, } from "./response-validation.js";
function appHttpsUrl(value) {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) {
        throw new TypeError("custd: app account URLs must use HTTPS without credentials");
    }
    return url;
}
/** The issuer's bound on a return path. */
const maxReturnPathBytes = 512;
function validReturnPath(path) {
    if (new TextEncoder().encode(path).length > maxReturnPathBytes || !path.startsWith("/") || path.startsWith("//")) {
        return false;
    }
    // No backslash, fragment, whitespace or control character: the issuer refuses each of them.
    return [...path].every((char) => char !== "\\" && char !== "#" && char.charCodeAt(0) > 0x20 && char.charCodeAt(0) !== 0x7f);
}
/** Issue a hosted settings entry ticket for the remembered application session. */
export async function createAppAccountEntry(options) {
    const issuer = appHttpsUrl(options.issuer);
    if (options.issuer !== issuer.origin && options.issuer !== `${issuer.origin}/`) {
        throw new TypeError("custd: account entry requires an HTTPS issuer origin");
    }
    const applicationOrigin = appHttpsUrl(options.applicationOrigin).origin;
    if (applicationOrigin !== options.applicationOrigin) {
        throw new TypeError("custd: account entry requires a serialized application origin");
    }
    if (options.returnPath !== undefined && !validReturnPath(options.returnPath)) {
        throw new TypeError("custd: account return path must be a path on the application origin");
    }
    const actionUrl = `${issuer.origin}/settings/entry`;
    const response = await requestWithAppGrant(options.fetch ?? globalThis.fetch.bind(globalThis), options.accessToken, new URL(`${actionUrl}/ticket`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(options.returnPath === undefined
            ? { applicationOrigin }
            : { applicationOrigin, returnPath: options.returnPath }),
    });
    if (!response.ok)
        throw new AppAccountEntryError(response.status);
    const entry = requireRecord(await response.json().catch(() => {
        throw new TypeError("custd: invalid app account entry response");
    }), "app account entry");
    const ticket = requireString(entry, "ticket", "app account entry");
    if (entry.actionUrl !== actionUrl || !/^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(ticket)) {
        throw new TypeError("custd: invalid app account entry response");
    }
    return { actionUrl, ticket };
}
/**
 * Open hosted account settings in the same tab from a browser app. It asks the issuer for a one-use
 * ticket and posts it in a native form, so settings shows a verified link back to the app.
 */
export async function openAppAccountSettings(options) {
    const page = options.document ?? globalThis.document;
    const entry = await createAppAccountEntry({
        ...options,
        applicationOrigin: options.applicationOrigin ?? globalThis.location.origin,
    });
    const form = page.createElement("form");
    form.method = "post";
    form.action = entry.actionUrl;
    form.target = "_self";
    form.hidden = true;
    const ticket = page.createElement("input");
    ticket.type = "hidden";
    ticket.name = "ticket";
    ticket.value = entry.ticket;
    form.append(ticket);
    page.body.append(form);
    form.submit();
}
export class AppAccountEntryError extends Error {
    constructor(status) {
        super(`custd: app account entry request failed (HTTP ${status})`);
        this.status = status;
        this.name = "AppAccountEntryError";
    }
}
export class CurrentAppProfileError extends Error {
    constructor(status) {
        super(`custd: current app profile request failed (HTTP ${status})`);
        this.status = status;
        this.name = "CurrentAppProfileError";
    }
}
const profilePath = "/api/v1/app/profile";
const photoPath = `${profilePath}/photo`;
const maxPhotoBytes = 256 * 1024;
const profileContext = "current app profile";
export class CurrentAppProfileClient {
    constructor(config) {
        this.config = config;
        const base = appHttpsUrl(config.apiBaseUrl);
        if (base.search || base.hash)
            throw new TypeError("custd: app profile API base URL must not carry a query or fragment");
        this.baseUrl = `${base.origin}${base.pathname.replace(/\/+$/, "")}`;
        this.fetch = config.fetch ?? globalThis.fetch.bind(globalThis);
    }
    read() {
        return this.profile(profilePath, { method: "GET" });
    }
    update(update) {
        return this.writeFields("PATCH", update);
    }
    /** Fill only previously uninitialized fields and return the current profile. */
    initialize(update) {
        return this.writeFields("POST", update);
    }
    writeFields(method, update) {
        return this.profile(profilePath, {
            method,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(update),
        });
    }
    async readPhoto() {
        const response = await this.request(photoPath, { method: "GET" });
        const photo = await response.blob();
        validatePhoto(photo);
        return photo;
    }
    uploadPhoto(photo) {
        return this.writePhoto("PUT", photo);
    }
    /** Fill a previously uninitialized photo and return the current profile. */
    initializePhoto(photo) {
        return this.writePhoto("POST", photo);
    }
    writePhoto(method, photo) {
        validatePhoto(photo);
        return this.profile(photoPath, { method, headers: { "Content-Type": photo.type }, body: photo });
    }
    removePhoto() {
        return this.profile(photoPath, { method: "DELETE" });
    }
    async profile(path, init) {
        const response = await this.request(path, init);
        return decodeProfile(await response.json());
    }
    async request(path, init) {
        const response = await requestWithAppGrant(this.fetch, await this.config.accessToken(), new URL(`${this.baseUrl}${path}`), init);
        if (!response.ok)
            throw new CurrentAppProfileError(response.status);
        return response;
    }
}
function requestWithAppGrant(fetcher, token, url, init) {
    if (!token || /\s/.test(token))
        throw new TypeError("custd: application access token is required");
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${token}`);
    return fetcher(url, { ...init, headers, redirect: "error", credentials: "omit", cache: "no-store" });
}
function validatePhoto(photo) {
    if (!["image/png", "image/webp"].includes(photo.type) || photo.size === 0 || photo.size > maxPhotoBytes) {
        throw new TypeError("custd: app profile photo must be PNG or WebP and at most 256 KiB");
    }
}
function decodeProfile(json) {
    const record = requireRecord(json, profileContext);
    const profile = {
        fields: requireObjectList(record, "fields", profileContext).map(decodeField),
        phoneNumberVerified: record.phoneNumberVerified === undefined ? false : requireBoolean(record, "phoneNumberVerified", profileContext),
    };
    if (record.address !== undefined)
        profile.address = decodeAddress(record.address);
    if (record.managedPhoto !== undefined)
        profile.managedPhoto = requireBoolean(record, "managedPhoto", profileContext);
    return profile;
}
const addressParts = ["streetAddress", "locality", "region", "postalCode", "country", "formatted"];
function decodeAddress(json) {
    const record = requireRecord(json, `${profileContext} address`);
    const address = {};
    for (const part of addressParts) {
        optionalString(record, part, `${profileContext} address`);
        if (typeof record[part] === "string")
            address[part] = record[part];
    }
    return address;
}
function decodeField(record) {
    const field = {
        fieldKey: requireString(record, "fieldKey", profileContext),
        present: requireBoolean(record, "present", profileContext),
        initialized: record.initialized === undefined ? false : requireBoolean(record, "initialized", profileContext),
        required: requireBoolean(record, "required", profileContext),
        editableBy: requireString(record, "editableBy", profileContext),
        editable: requireBoolean(record, "editable", profileContext),
    };
    optionalString(record, "value", profileContext);
    if (typeof record.value === "string")
        field.value = record.value;
    return field;
}
