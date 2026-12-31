import { CurrentAppProfileCalls } from "./app-account-calls.js";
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
    constructor(status, details) {
        const suffix = details?.code ? ` [${details.code}]` : "";
        super(`custd: current app profile request failed (HTTP ${status})${suffix}`);
        this.status = status;
        this.name = "CurrentAppProfileError";
        if (details?.code !== undefined)
            this.code = details.code;
        if (details?.detail !== undefined)
            this.detail = details.detail;
        if (details?.fields !== undefined)
            this.fields = details.fields;
        if (details?.retryAt !== undefined)
            this.retryAt = details.retryAt;
    }
}
export const CONTACT_POINT_KINDS = ["email", "phone"];
const photoPath = "/app/profile/photo";
const contactsPath = "/app/profile/contacts";
const contactEmailsPath = `${contactsPath}/emails`;
const contactPhonesPath = `${contactsPath}/phones`;
const maxPhotoBytes = 256 * 1024;
export class CurrentAppProfileClient extends CurrentAppProfileCalls {
    constructor(config) {
        super(async (method, path, body, options) => {
            const response = await this.send(path, {
                method,
                ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
                signal: options?.signal,
            });
            return decodeProfile(await response.json());
        });
        this.config = config;
        const base = appHttpsUrl(config.apiBaseUrl);
        if (base.search || base.hash)
            throw new TypeError("custd: app profile API base URL must not carry a query or fragment");
        this.baseUrl = `${base.origin}${base.pathname.replace(/\/+$/, "")}`;
        this.fetch = config.fetch ?? globalThis.fetch.bind(globalThis);
    }
    async readPhoto() {
        const response = await this.send(photoPath, { method: "GET" });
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
    /** List every email address and phone number linked to the signed-in application user. */
    async listContacts(options) {
        return decodeContactPointList(await this.sendJson("GET", contactsPath, undefined, options));
    }
    /** Link an additional email address to the signed-in application user. */
    async addEmail(body, options) {
        return decodeContactEmailPoint(await this.sendJson("POST", contactEmailsPath, body, options));
    }
    /** Remove a linked email address from the signed-in application user. */
    async removeEmail(linkId, options) {
        return decodeContactPointList(await this.sendJson("DELETE", `${contactEmailsPath}/${encodeContactLinkId(linkId)}`, undefined, options));
    }
    /** Promote a linked email address to primary. */
    async promoteEmail(linkId, options) {
        return decodeContactEmailPoint(await this.sendJson("POST", `${contactEmailsPath}/${encodeContactLinkId(linkId)}/primary`, undefined, options));
    }
    /** Start a verification challenge for a linked email address. */
    async startEmailVerification(linkId, options) {
        return decodeContactVerificationChallenge(await this.sendJson("POST", `${contactEmailsPath}/${encodeContactLinkId(linkId)}/verify`, undefined, options));
    }
    /** Confirm a linked email address verification challenge with its one-time code. */
    async confirmEmailVerification(linkId, body, options) {
        return decodeContactEmailPoint(await this.sendJson("POST", `${contactEmailsPath}/${encodeContactLinkId(linkId)}/verify/confirm`, body, options));
    }
    /** Link an additional phone number to the signed-in application user. */
    async addPhone(body, options) {
        return decodeContactPhonePoint(await this.sendJson("POST", contactPhonesPath, body, options));
    }
    /** Remove a linked phone number from the signed-in application user. */
    async removePhone(linkId, options) {
        return decodeContactPointList(await this.sendJson("DELETE", `${contactPhonesPath}/${encodeContactLinkId(linkId)}`, undefined, options));
    }
    /** Promote a linked phone number to primary. */
    async promotePhone(linkId, options) {
        return decodeContactPhonePoint(await this.sendJson("POST", `${contactPhonesPath}/${encodeContactLinkId(linkId)}/primary`, undefined, options));
    }
    /** Start a verification challenge for a linked phone number. */
    async startPhoneVerification(linkId, options) {
        return decodeContactVerificationChallenge(await this.sendJson("POST", `${contactPhonesPath}/${encodeContactLinkId(linkId)}/verify`, undefined, options));
    }
    /** Confirm a linked phone number verification challenge with its one-time code. */
    async confirmPhoneVerification(linkId, body, options) {
        return decodeContactPhonePoint(await this.sendJson("POST", `${contactPhonesPath}/${encodeContactLinkId(linkId)}/verify/confirm`, body, options));
    }
    async sendJson(method, path, body, options) {
        const response = await this.send(path, {
            method,
            ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
            signal: options?.signal,
        });
        return response.json();
    }
    async writePhoto(method, photo) {
        validatePhoto(photo);
        const response = await this.send(photoPath, { method, headers: { "Content-Type": photo.type }, body: photo });
        return decodeProfile(await response.json());
    }
    async send(path, init) {
        const response = await requestWithAppGrant(this.fetch, await this.config.accessToken(), new URL(`${this.baseUrl}/api/v1${path}`), init);
        if (!response.ok) {
            throw new CurrentAppProfileError(response.status, await parseCurrentAppProfileErrorDetails(response));
        }
        return response;
    }
}
function nonEmptyString(value) {
    return typeof value === "string" && value.trim() !== "" ? value : undefined;
}
function parseProblemFields(value) {
    if (typeof value !== "object" || value === null || Array.isArray(value))
        return undefined;
    const fields = {};
    let count = 0;
    for (const [key, entryValue] of Object.entries(value)) {
        if (typeof entryValue === "string") {
            fields[key] = entryValue;
            count += 1;
        }
    }
    return count > 0 ? fields : undefined;
}
async function parseCurrentAppProfileErrorDetails(response) {
    const text = await response.text().catch(() => "");
    if (text.trim() === "")
        return undefined;
    let parsed;
    try {
        parsed = JSON.parse(text);
    }
    catch {
        return undefined;
    }
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed))
        return undefined;
    const record = parsed;
    const code = nonEmptyString(record.code);
    const detail = nonEmptyString(record.detail);
    const fields = parseProblemFields(record.fields);
    const retryAt = nonEmptyString(record.retryAt);
    if (code === undefined && detail === undefined && fields === undefined && retryAt === undefined) {
        return undefined;
    }
    return {
        ...(code === undefined ? {} : { code }),
        ...(detail === undefined ? {} : { detail }),
        ...(fields === undefined ? {} : { fields }),
        ...(retryAt === undefined ? {} : { retryAt }),
    };
}
function requestWithAppGrant(fetcher, token, url, init) {
    if (!token || /\s/.test(token))
        throw new TypeError("custd: application access token is required");
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${token}`);
    // Workers refuse "error". With "manual" a redirect is not followed, and its answer is not a success.
    return fetcher(url, { ...init, headers, redirect: "manual", credentials: "omit", cache: "no-store" });
}
function validatePhoto(photo) {
    if (!["image/png", "image/webp"].includes(photo.type) || photo.size === 0 || photo.size > maxPhotoBytes) {
        throw new TypeError("custd: app profile photo must be PNG or WebP and at most 256 KiB");
    }
}
const profileContext = "current app profile";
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
const contactContext = "current app profile contacts";
function encodeContactLinkId(linkId) {
    const trimmed = linkId.trim();
    if (!trimmed)
        throw new TypeError("custd: contact linkId is required");
    return encodeURIComponent(trimmed);
}
function decodeContactPointList(json) {
    const record = requireRecord(json, contactContext);
    const emailsRaw = record.emails === null || record.emails === undefined ? [] : requireObjectList(record, "emails", contactContext);
    const phonesRaw = record.phones === null || record.phones === undefined ? [] : requireObjectList(record, "phones", contactContext);
    const result = {
        emails: emailsRaw.map(decodeContactEmailPoint),
        phones: phonesRaw.map(decodeContactPhonePoint),
    };
    optionalString(record, "defaultPhoneRegion", contactContext);
    if (typeof record.defaultPhoneRegion === "string")
        result.defaultPhoneRegion = record.defaultPhoneRegion;
    return result;
}
function decodeContactEmailPoint(json) {
    const record = requireRecord(json, `${contactContext} email`);
    const point = {
        id: requireString(record, "id", `${contactContext} email`),
        email: requireString(record, "email", `${contactContext} email`),
        isPrimary: requireBoolean(record, "isPrimary", `${contactContext} email`),
        verified: requireBoolean(record, "verified", `${contactContext} email`),
        createdAt: requireString(record, "createdAt", `${contactContext} email`),
        updatedAt: requireString(record, "updatedAt", `${contactContext} email`),
    };
    optionalString(record, "verificationMethod", `${contactContext} email`);
    if (typeof record.verificationMethod === "string")
        point.verificationMethod = record.verificationMethod;
    optionalString(record, "verifiedAt", `${contactContext} email`);
    if (typeof record.verifiedAt === "string")
        point.verifiedAt = record.verifiedAt;
    return point;
}
function decodeContactPhonePoint(json) {
    const record = requireRecord(json, `${contactContext} phone`);
    const point = {
        id: requireString(record, "id", `${contactContext} phone`),
        e164: requireString(record, "e164", `${contactContext} phone`),
        isPrimary: requireBoolean(record, "isPrimary", `${contactContext} phone`),
        verified: requireBoolean(record, "verified", `${contactContext} phone`),
        createdAt: requireString(record, "createdAt", `${contactContext} phone`),
        updatedAt: requireString(record, "updatedAt", `${contactContext} phone`),
    };
    for (const key of ["epp", "international", "national", "numberType", "verificationMethod", "verifiedAt"]) {
        optionalString(record, key, `${contactContext} phone`);
        if (typeof record[key] === "string")
            point[key] = record[key];
    }
    return point;
}
function decodeContactVerificationChallenge(json) {
    const record = requireRecord(json, `${contactContext} verification challenge`);
    const kind = requireString(record, "contactKind", `${contactContext} verification challenge`);
    if (kind !== "email" && kind !== "phone") {
        throw new TypeError(`custd: invalid ${contactContext} verification challenge contactKind`);
    }
    return {
        contactKind: kind,
        linkId: requireString(record, "linkId", `${contactContext} verification challenge`),
        destination: requireString(record, "destination", `${contactContext} verification challenge`),
        expiresAt: requireString(record, "expiresAt", `${contactContext} verification challenge`),
        lastSentAt: requireString(record, "lastSentAt", `${contactContext} verification challenge`),
    };
}
