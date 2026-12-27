var __classPrivateFieldSet = (this && this.__classPrivateFieldSet) || function (receiver, state, value, kind, f) {
    if (kind === "m") throw new TypeError("Private method is not writable");
    if (kind === "a" && !f) throw new TypeError("Private accessor was defined without a setter");
    if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot write private member to an object whose class did not declare it");
    return (kind === "a" ? f.call(receiver, value) : f ? f.value = value : state.set(receiver, value)), value;
};
var __classPrivateFieldGet = (this && this.__classPrivateFieldGet) || function (receiver, state, kind, f) {
    if (kind === "a" && !f) throw new TypeError("Private accessor was defined without a getter");
    if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot read private member from an object whose class did not declare it");
    return kind === "m" ? f : kind === "a" ? f.call(receiver) : f ? f.value : state.get(receiver);
};
var _CredentialEntries_instances, _CredentialEntries_open, _CredentialEntries_account, _CredentialEntries_join, _CredentialEntries_get, _CredentialEntries_writeParts, _CredentialEntries_removeReplaced, _CredentialEntries_clearSlot, _CredentialEntries_remove, _CredentialEntries_part;
import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
// One sign-in credential kept in a credential store whose entries have a size limit.
//
// Windows Credential Manager allows 2560 bytes for one entry, which is 1280 characters for the
// stores that write UTF-16. A token signed with a 4096-bit key is larger, so a large credential
// is split across numbered part entries.
//
// The account's own entry is the commit point. It holds either the credential itself or a
// manifest naming a slot and the checksum of its parts. A save writes the slot the manifest does
// not name and only then replaces the manifest, so a crash at any moment leaves the old
// credential or the new one, never a mix.
//
// Savers hold the account's lock (credential-lock.ts). Version 3.203.0 has no lock and may be
// writing either of its slots at any moment, so a save never writes or removes those; only
// clearing the credential does.
const MAX_ENTRY_LENGTH = 1200;
const SLOTS = ["c", "d"];
const LEGACY_SLOTS = ["a", "b"];
/** Covers a load that meets another process replacing the credential. */
const LOAD_ATTEMPTS = 3;
const GO_KEYRING_BASE64_PREFIX = "go-keyring-base64:";
const GO_KEYRING_HEX_PREFIX = "go-keyring-encoded:";
/**
 * Canonical Windows Credential Manager target name shared by every Custd SDK.
 * Matches `github.com/zalando/go-keyring`, which always uses `${service}:${account}`.
 */
export function windowsCredentialTarget(service, account) {
    return `${service}:${account}`;
}
/**
 * Wraps canonical and legacy credential entries so reads fall back to `legacy`, writes always
 * target `canonical`, and deletes remove both entries when present.
 */
export function withLegacyEntryFallback(canonical, legacy) {
    return {
        getPassword: () => canonical.getPassword() ?? legacy.getPassword(),
        setPassword: (password) => canonical.setPassword(password),
        deletePassword: () => {
            const removedCanonical = canonical.getPassword() !== null ? canonical.deletePassword() : false;
            const removedLegacy = legacy.getPassword() !== null ? legacy.deletePassword() : false;
            return removedCanonical || removedLegacy;
        },
    };
}
/** The entries that hold one account's credential. */
export class CredentialEntries {
    constructor(open, account) {
        _CredentialEntries_instances.add(this);
        _CredentialEntries_open.set(this, void 0);
        _CredentialEntries_account.set(this, void 0);
        __classPrivateFieldSet(this, _CredentialEntries_open, open, "f");
        __classPrivateFieldSet(this, _CredentialEntries_account, account, "f");
    }
    /**
     * The stored credential. One whose parts are missing or do not match their checksum counts as
     * not stored: the person signs in again, which replaces it.
     */
    load() {
        for (let attempt = 0; attempt < LOAD_ATTEMPTS; attempt += 1) {
            const stored = __classPrivateFieldGet(this, _CredentialEntries_instances, "m", _CredentialEntries_get).call(this, __classPrivateFieldGet(this, _CredentialEntries_account, "f"));
            if (stored === undefined)
                return undefined;
            const manifest = parseManifest(stored);
            if (!manifest)
                return stored;
            const credential = __classPrivateFieldGet(this, _CredentialEntries_instances, "m", _CredentialEntries_join).call(this, manifest);
            if (credential !== undefined)
                return credential;
        }
        return undefined;
    }
    save(credential) {
        if (Buffer.byteLength(credential) <= MAX_ENTRY_LENGTH) {
            __classPrivateFieldGet(this, _CredentialEntries_open, "f").call(this, __classPrivateFieldGet(this, _CredentialEntries_account, "f")).setPassword(credential);
            __classPrivateFieldGet(this, _CredentialEntries_instances, "m", _CredentialEntries_removeReplaced).call(this, SLOTS);
            return;
        }
        const current = parseManifest(__classPrivateFieldGet(this, _CredentialEntries_instances, "m", _CredentialEntries_get).call(this, __classPrivateFieldGet(this, _CredentialEntries_account, "f")) ?? "");
        const [slot, replaced] = current?.slot === SLOTS[0] ? [SLOTS[1], SLOTS[0]] : SLOTS;
        const manifest = __classPrivateFieldGet(this, _CredentialEntries_instances, "m", _CredentialEntries_writeParts).call(this, slot, credential);
        __classPrivateFieldGet(this, _CredentialEntries_open, "f").call(this, __classPrivateFieldGet(this, _CredentialEntries_account, "f")).setPassword(JSON.stringify(manifest));
        __classPrivateFieldGet(this, _CredentialEntries_instances, "m", _CredentialEntries_removeReplaced).call(this, [replaced]);
    }
    /** Removes the credential and every part of it. */
    clear() {
        __classPrivateFieldGet(this, _CredentialEntries_instances, "m", _CredentialEntries_remove).call(this, __classPrivateFieldGet(this, _CredentialEntries_open, "f").call(this, __classPrivateFieldGet(this, _CredentialEntries_account, "f")));
        for (const slot of [...SLOTS, ...LEGACY_SLOTS])
            __classPrivateFieldGet(this, _CredentialEntries_instances, "m", _CredentialEntries_clearSlot).call(this, slot);
    }
}
_CredentialEntries_open = new WeakMap(), _CredentialEntries_account = new WeakMap(), _CredentialEntries_instances = new WeakSet(), _CredentialEntries_join = function _CredentialEntries_join(manifest) {
    let encoded = "";
    for (let index = 0; index < manifest.parts; index += 1) {
        encoded += __classPrivateFieldGet(this, _CredentialEntries_instances, "m", _CredentialEntries_get).call(this, `${__classPrivateFieldGet(this, _CredentialEntries_account, "f")}#${manifest.slot}#${index}`) ?? "";
    }
    if (checksum(encoded) !== manifest.sha256)
        return undefined;
    return Buffer.from(encoded, "base64").toString();
}, _CredentialEntries_get = function _CredentialEntries_get(account) {
    const raw = __classPrivateFieldGet(this, _CredentialEntries_open, "f").call(this, account).getPassword();
    return raw === null ? undefined : unwrapGoKeyringValue(raw);
}, _CredentialEntries_writeParts = function _CredentialEntries_writeParts(slot, credential) {
    const encoded = Buffer.from(credential).toString("base64");
    const parts = Math.ceil(encoded.length / MAX_ENTRY_LENGTH);
    for (let index = 0; index < parts; index += 1) {
        const start = index * MAX_ENTRY_LENGTH;
        __classPrivateFieldGet(this, _CredentialEntries_instances, "m", _CredentialEntries_part).call(this, slot, index).setPassword(encoded.slice(start, start + MAX_ENTRY_LENGTH));
    }
    return { slot, parts, sha256: checksum(encoded) };
}, _CredentialEntries_removeReplaced = function _CredentialEntries_removeReplaced(slots) {
    for (const slot of slots) {
        try {
            __classPrivateFieldGet(this, _CredentialEntries_instances, "m", _CredentialEntries_clearSlot).call(this, slot);
        }
        catch {
            // Left for the next save or clear.
        }
    }
}, _CredentialEntries_clearSlot = function _CredentialEntries_clearSlot(slot) {
    let count = 0;
    while (__classPrivateFieldGet(this, _CredentialEntries_instances, "m", _CredentialEntries_part).call(this, slot, count).getPassword() !== null)
        count += 1;
    for (let index = count - 1; index >= 0; index -= 1)
        __classPrivateFieldGet(this, _CredentialEntries_instances, "m", _CredentialEntries_remove).call(this, __classPrivateFieldGet(this, _CredentialEntries_instances, "m", _CredentialEntries_part).call(this, slot, index));
}, _CredentialEntries_remove = function _CredentialEntries_remove(entry) {
    // Deleting a missing entry is an error in some stores.
    if (entry.getPassword() !== null)
        entry.deletePassword();
}, _CredentialEntries_part = function _CredentialEntries_part(slot, index) {
    return __classPrivateFieldGet(this, _CredentialEntries_open, "f").call(this, `${__classPrivateFieldGet(this, _CredentialEntries_account, "f")}#${slot}#${index}`);
};
function checksum(encoded) {
    return createHash("sha256").update(encoded).digest("hex");
}
/** Unwraps values written by `github.com/zalando/go-keyring` on macOS. */
function unwrapGoKeyringValue(raw) {
    if (raw.startsWith(GO_KEYRING_BASE64_PREFIX)) {
        const encoded = raw.slice(GO_KEYRING_BASE64_PREFIX.length);
        return Buffer.from(encoded, "base64").toString("utf8");
    }
    if (raw.startsWith(GO_KEYRING_HEX_PREFIX)) {
        const decoded = decodeHexUtf8(raw.slice(GO_KEYRING_HEX_PREFIX.length));
        return decoded ?? raw;
    }
    return raw;
}
function decodeHexUtf8(hex) {
    if (hex.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(hex))
        return undefined;
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < hex.length; i += 2) {
        bytes[i / 2] = Number.parseInt(hex.slice(i, i + 2), 16);
    }
    try {
        return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    }
    catch {
        return undefined;
    }
}
function parseManifest(stored) {
    try {
        const value = JSON.parse(stored);
        return value && typeof value === "object" && value.parts ? value : undefined;
    }
    catch {
        return undefined;
    }
}
