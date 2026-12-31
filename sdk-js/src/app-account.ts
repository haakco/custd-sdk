import type {
  AddContactEmailRequest,
  AddContactPhoneRequest,
  ContactEmailPoint,
  ContactPhonePoint,
} from "./admin-auth-project-calls.js";
import { type CurrentAppProfile, CurrentAppProfileCalls, type CurrentAppProfileField } from "./app-account-calls.js";
import type { RequestOptions } from "./request.js";
import {
  optionalString,
  requireBoolean,
  requireObjectList,
  requireRecord,
  requireString,
} from "./response-validation.js";
import type { ApplicationProfileAddress } from "./shared-types.js";

function appHttpsUrl(value: string): URL {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password) {
    throw new TypeError("custd: app account URLs must use HTTPS without credentials");
  }
  return url;
}

export type CreateAppAccountEntryOptions = {
  /** The trusted issuer that authenticated this application session. */
  issuer: string;
  /** The registered application's serialized HTTPS origin. */
  applicationOrigin: string;
  accessToken: string;
  /**
   * The page on the application origin hosted settings links back to, such as "/mine". Defaults to
   * the application's home. Never pass the current URL blindly: a fragment or path may hold a link token.
   */
  returnPath?: string;
  fetch?: typeof globalThis.fetch;
};

/** The issuer's bound on a return path. */
const maxReturnPathBytes = 512;

function validReturnPath(path: string): boolean {
  if (new TextEncoder().encode(path).length > maxReturnPathBytes || !path.startsWith("/") || path.startsWith("//")) {
    return false;
  }
  // No backslash, fragment, whitespace or control character: the issuer refuses each of them.
  return [...path].every(
    (char) => char !== "\\" && char !== "#" && char.charCodeAt(0) > 0x20 && char.charCodeAt(0) !== 0x7f,
  );
}

export type AppAccountEntry = {
  actionUrl: string;
  /** A short-lived, one-use credential for the form body. Keep it out of URLs and logs. */
  ticket: string;
};

/** Issue a hosted settings entry ticket for the remembered application session. */
export async function createAppAccountEntry(options: CreateAppAccountEntryOptions): Promise<AppAccountEntry> {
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
  const response = await requestWithAppGrant(
    options.fetch ?? globalThis.fetch.bind(globalThis),
    options.accessToken,
    new URL(`${actionUrl}/ticket`),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        options.returnPath === undefined
          ? { applicationOrigin }
          : { applicationOrigin, returnPath: options.returnPath },
      ),
    },
  );
  if (!response.ok) throw new AppAccountEntryError(response.status);
  const entry = requireRecord(
    await response.json().catch(() => {
      throw new TypeError("custd: invalid app account entry response");
    }),
    "app account entry",
  );
  const ticket = requireString(entry, "ticket", "app account entry");
  if (entry.actionUrl !== actionUrl || !/^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(ticket)) {
    throw new TypeError("custd: invalid app account entry response");
  }
  return { actionUrl, ticket };
}

export type OpenAppAccountSettingsOptions = Omit<CreateAppAccountEntryOptions, "applicationOrigin"> & {
  /** Defaults to the page's own origin, which must be registered for the application. */
  applicationOrigin?: string;
  /** Defaults to the page's document; pass one in tests. */
  document?: Document;
};

/**
 * Open hosted account settings in the same tab from a browser app. It asks the issuer for a one-use
 * ticket and posts it in a native form, so settings shows a verified link back to the app.
 */
export async function openAppAccountSettings(options: OpenAppAccountSettingsOptions): Promise<void> {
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
  constructor(readonly status: number) {
    super(`custd: app account entry request failed (HTTP ${status})`);
    this.name = "AppAccountEntryError";
  }
}

export type CurrentAppProfileClientConfig = {
  /** The Custd API base URL; a path prefix, such as a same-origin proxy's, is kept. */
  apiBaseUrl: string;
  /** Returns the current end-user access token with the application's profile scope. */
  accessToken: () => string | Promise<string>;
  fetch?: typeof globalThis.fetch;
};

export type CurrentAppProfileErrorDetails = {
  code?: string;
  detail?: string;
  fields?: Record<string, string>;
  retryAt?: string;
};

export class CurrentAppProfileError extends Error {
  readonly code?: string;
  readonly detail?: string;
  readonly fields?: Record<string, string>;
  readonly retryAt?: string;

  constructor(
    readonly status: number,
    details?: CurrentAppProfileErrorDetails,
  ) {
    const suffix = details?.code ? ` [${details.code}]` : "";
    super(`custd: current app profile request failed (HTTP ${status})${suffix}`);
    this.name = "CurrentAppProfileError";
    if (details?.code !== undefined) this.code = details.code;
    if (details?.detail !== undefined) this.detail = details.detail;
    if (details?.fields !== undefined) this.fields = details.fields;
    if (details?.retryAt !== undefined) this.retryAt = details.retryAt;
  }
}

export const CONTACT_POINT_KINDS = ["email", "phone"] as const;

export type ContactPointKind = (typeof CONTACT_POINT_KINDS)[number];

/** All email and phone contact points linked to the signed-in application user. */
export type ContactPointList = {
  emails: ContactEmailPoint[];
  phones: ContactPhonePoint[];
  defaultPhoneRegion?: string;
};

/** One-time verification code submission for a linked email or phone contact point. */
export type ConfirmContactVerificationRequest = {
  code: string;
};

/** Active email or phone verification challenge returned when verification starts. */
export type ContactVerificationChallengeResponse = {
  contactKind: ContactPointKind;
  linkId: string;
  destination: string;
  expiresAt: string;
  lastSentAt: string;
};

const photoPath = "/app/profile/photo";
const contactsPath = "/app/profile/contacts";
const contactEmailsPath = `${contactsPath}/emails`;
const contactPhonesPath = `${contactsPath}/phones`;
const maxPhotoBytes = 256 * 1024;

export class CurrentAppProfileClient extends CurrentAppProfileCalls {
  private readonly baseUrl: string;
  private readonly fetch: typeof globalThis.fetch;

  constructor(private readonly config: CurrentAppProfileClientConfig) {
    super(async (method, path, body, options) => {
      const response = await this.send(path, {
        method,
        ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
        signal: options?.signal,
      });
      return decodeProfile(await response.json()) as never;
    });
    const base = appHttpsUrl(config.apiBaseUrl);
    if (base.search || base.hash)
      throw new TypeError("custd: app profile API base URL must not carry a query or fragment");
    this.baseUrl = `${base.origin}${base.pathname.replace(/\/+$/, "")}`;
    this.fetch = config.fetch ?? globalThis.fetch.bind(globalThis);
  }

  async readPhoto(): Promise<Blob> {
    const response = await this.send(photoPath, { method: "GET" });
    const photo = await response.blob();
    validatePhoto(photo);
    return photo;
  }

  uploadPhoto(photo: Blob): Promise<CurrentAppProfile> {
    return this.writePhoto("PUT", photo);
  }

  /** Fill a previously uninitialized photo and return the current profile. */
  initializePhoto(photo: Blob): Promise<CurrentAppProfile> {
    return this.writePhoto("POST", photo);
  }

  /** List every email address and phone number linked to the signed-in application user. */
  async listContacts(options?: RequestOptions): Promise<ContactPointList> {
    return decodeContactPointList(await this.sendJson("GET", contactsPath, undefined, options));
  }

  /** Link an additional email address to the signed-in application user. */
  async addEmail(body: AddContactEmailRequest, options?: RequestOptions): Promise<ContactEmailPoint> {
    return decodeContactEmailPoint(await this.sendJson("POST", contactEmailsPath, body, options));
  }

  /** Remove a linked email address from the signed-in application user. */
  async removeEmail(linkId: string, options?: RequestOptions): Promise<ContactPointList> {
    return decodeContactPointList(
      await this.sendJson("DELETE", `${contactEmailsPath}/${encodeContactLinkId(linkId)}`, undefined, options),
    );
  }

  /** Promote a linked email address to primary. */
  async promoteEmail(linkId: string, options?: RequestOptions): Promise<ContactEmailPoint> {
    return decodeContactEmailPoint(
      await this.sendJson("POST", `${contactEmailsPath}/${encodeContactLinkId(linkId)}/primary`, undefined, options),
    );
  }

  /** Start a verification challenge for a linked email address. */
  async startEmailVerification(
    linkId: string,
    options?: RequestOptions,
  ): Promise<ContactVerificationChallengeResponse> {
    return decodeContactVerificationChallenge(
      await this.sendJson("POST", `${contactEmailsPath}/${encodeContactLinkId(linkId)}/verify`, undefined, options),
    );
  }

  /** Confirm a linked email address verification challenge with its one-time code. */
  async confirmEmailVerification(
    linkId: string,
    body: ConfirmContactVerificationRequest,
    options?: RequestOptions,
  ): Promise<ContactEmailPoint> {
    return decodeContactEmailPoint(
      await this.sendJson("POST", `${contactEmailsPath}/${encodeContactLinkId(linkId)}/verify/confirm`, body, options),
    );
  }

  /** Link an additional phone number to the signed-in application user. */
  async addPhone(body: AddContactPhoneRequest, options?: RequestOptions): Promise<ContactPhonePoint> {
    return decodeContactPhonePoint(await this.sendJson("POST", contactPhonesPath, body, options));
  }

  /** Remove a linked phone number from the signed-in application user. */
  async removePhone(linkId: string, options?: RequestOptions): Promise<ContactPointList> {
    return decodeContactPointList(
      await this.sendJson("DELETE", `${contactPhonesPath}/${encodeContactLinkId(linkId)}`, undefined, options),
    );
  }

  /** Promote a linked phone number to primary. */
  async promotePhone(linkId: string, options?: RequestOptions): Promise<ContactPhonePoint> {
    return decodeContactPhonePoint(
      await this.sendJson("POST", `${contactPhonesPath}/${encodeContactLinkId(linkId)}/primary`, undefined, options),
    );
  }

  /** Start a verification challenge for a linked phone number. */
  async startPhoneVerification(
    linkId: string,
    options?: RequestOptions,
  ): Promise<ContactVerificationChallengeResponse> {
    return decodeContactVerificationChallenge(
      await this.sendJson("POST", `${contactPhonesPath}/${encodeContactLinkId(linkId)}/verify`, undefined, options),
    );
  }

  /** Confirm a linked phone number verification challenge with its one-time code. */
  async confirmPhoneVerification(
    linkId: string,
    body: ConfirmContactVerificationRequest,
    options?: RequestOptions,
  ): Promise<ContactPhonePoint> {
    return decodeContactPhonePoint(
      await this.sendJson("POST", `${contactPhonesPath}/${encodeContactLinkId(linkId)}/verify/confirm`, body, options),
    );
  }

  private async sendJson(method: string, path: string, body?: unknown, options?: RequestOptions): Promise<unknown> {
    const response = await this.send(path, {
      method,
      ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
      signal: options?.signal,
    });
    return response.json();
  }

  private async writePhoto(method: "PUT" | "POST", photo: Blob): Promise<CurrentAppProfile> {
    validatePhoto(photo);
    const response = await this.send(photoPath, { method, headers: { "Content-Type": photo.type }, body: photo });
    return decodeProfile(await response.json());
  }

  private async send(path: string, init: RequestInit): Promise<Response> {
    const response = await requestWithAppGrant(
      this.fetch,
      await this.config.accessToken(),
      new URL(`${this.baseUrl}/api/v1${path}`),
      init,
    );
    if (!response.ok) {
      throw new CurrentAppProfileError(response.status, await parseCurrentAppProfileErrorDetails(response));
    }
    return response;
  }
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

function parseProblemFields(value: unknown): Record<string, string> | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  const fields: Record<string, string> = {};
  let count = 0;
  for (const [key, entryValue] of Object.entries(value)) {
    if (typeof entryValue === "string") {
      fields[key] = entryValue;
      count += 1;
    }
  }
  return count > 0 ? fields : undefined;
}

async function parseCurrentAppProfileErrorDetails(
  response: Response,
): Promise<CurrentAppProfileErrorDetails | undefined> {
  const text = await response.text().catch(() => "");
  if (text.trim() === "") return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return undefined;
  const record = parsed as Record<string, unknown>;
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

function requestWithAppGrant(
  fetcher: typeof globalThis.fetch,
  token: string,
  url: URL,
  init: RequestInit,
): Promise<Response> {
  if (!token || /\s/.test(token)) throw new TypeError("custd: application access token is required");
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  // Workers refuse "error". With "manual" a redirect is not followed, and its answer is not a success.
  return fetcher(url, { ...init, headers, redirect: "manual", credentials: "omit", cache: "no-store" });
}

function validatePhoto(photo: Blob): void {
  if (!["image/png", "image/webp"].includes(photo.type) || photo.size === 0 || photo.size > maxPhotoBytes) {
    throw new TypeError("custd: app profile photo must be PNG or WebP and at most 256 KiB");
  }
}

const profileContext = "current app profile";

function decodeProfile(json: unknown): CurrentAppProfile {
  const record = requireRecord(json, profileContext);
  const profile: CurrentAppProfile = {
    fields: requireObjectList(record, "fields", profileContext).map(decodeField),
    phoneNumberVerified:
      record.phoneNumberVerified === undefined ? false : requireBoolean(record, "phoneNumberVerified", profileContext),
  };
  if (record.address !== undefined) profile.address = decodeAddress(record.address);
  if (record.managedPhoto !== undefined) profile.managedPhoto = requireBoolean(record, "managedPhoto", profileContext);
  return profile;
}

const addressParts = ["streetAddress", "locality", "region", "postalCode", "country", "formatted"] as const;

function decodeAddress(json: unknown): ApplicationProfileAddress {
  const record = requireRecord(json, `${profileContext} address`);
  const address: ApplicationProfileAddress = {};
  for (const part of addressParts) {
    optionalString(record, part, `${profileContext} address`);
    if (typeof record[part] === "string") address[part] = record[part];
  }
  return address;
}

function decodeField(record: Record<string, unknown>): CurrentAppProfileField {
  const field: CurrentAppProfileField = {
    fieldKey: requireString(record, "fieldKey", profileContext),
    present: requireBoolean(record, "present", profileContext),
    initialized: record.initialized === undefined ? false : requireBoolean(record, "initialized", profileContext),
    required: requireBoolean(record, "required", profileContext),
    editableBy: requireString(record, "editableBy", profileContext),
    editable: requireBoolean(record, "editable", profileContext),
  };
  optionalString(record, "value", profileContext);
  if (typeof record.value === "string") field.value = record.value;
  return field;
}

const contactContext = "current app profile contacts";

function encodeContactLinkId(linkId: string): string {
  const trimmed = linkId.trim();
  if (!trimmed) throw new TypeError("custd: contact linkId is required");
  return encodeURIComponent(trimmed);
}

function decodeContactPointList(json: unknown): ContactPointList {
  const record = requireRecord(json, contactContext);
  const emailsRaw =
    record.emails === null || record.emails === undefined ? [] : requireObjectList(record, "emails", contactContext);
  const phonesRaw =
    record.phones === null || record.phones === undefined ? [] : requireObjectList(record, "phones", contactContext);
  const result: ContactPointList = {
    emails: emailsRaw.map(decodeContactEmailPoint),
    phones: phonesRaw.map(decodeContactPhonePoint),
  };
  optionalString(record, "defaultPhoneRegion", contactContext);
  if (typeof record.defaultPhoneRegion === "string") result.defaultPhoneRegion = record.defaultPhoneRegion;
  return result;
}

function decodeContactEmailPoint(json: unknown): ContactEmailPoint {
  const record = requireRecord(json, `${contactContext} email`);
  const point: ContactEmailPoint = {
    id: requireString(record, "id", `${contactContext} email`),
    email: requireString(record, "email", `${contactContext} email`),
    isPrimary: requireBoolean(record, "isPrimary", `${contactContext} email`),
    verified: requireBoolean(record, "verified", `${contactContext} email`),
    createdAt: requireString(record, "createdAt", `${contactContext} email`),
    updatedAt: requireString(record, "updatedAt", `${contactContext} email`),
  };
  optionalString(record, "verificationMethod", `${contactContext} email`);
  if (typeof record.verificationMethod === "string") point.verificationMethod = record.verificationMethod;
  optionalString(record, "verifiedAt", `${contactContext} email`);
  if (typeof record.verifiedAt === "string") point.verifiedAt = record.verifiedAt;
  return point;
}

function decodeContactPhonePoint(json: unknown): ContactPhonePoint {
  const record = requireRecord(json, `${contactContext} phone`);
  const point: ContactPhonePoint = {
    id: requireString(record, "id", `${contactContext} phone`),
    e164: requireString(record, "e164", `${contactContext} phone`),
    isPrimary: requireBoolean(record, "isPrimary", `${contactContext} phone`),
    verified: requireBoolean(record, "verified", `${contactContext} phone`),
    createdAt: requireString(record, "createdAt", `${contactContext} phone`),
    updatedAt: requireString(record, "updatedAt", `${contactContext} phone`),
  };
  for (const key of ["epp", "international", "national", "numberType", "verificationMethod", "verifiedAt"] as const) {
    optionalString(record, key, `${contactContext} phone`);
    if (typeof record[key] === "string") point[key] = record[key];
  }
  return point;
}

function decodeContactVerificationChallenge(json: unknown): ContactVerificationChallengeResponse {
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
