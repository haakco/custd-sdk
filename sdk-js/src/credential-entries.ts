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
const SLOTS = ["c", "d"] as const;
const LEGACY_SLOTS = ["a", "b"] as const;
/** Covers a load that meets another process replacing the credential. */
const LOAD_ATTEMPTS = 3;
const GO_KEYRING_BASE64_PREFIX = "go-keyring-base64:";
const GO_KEYRING_HEX_PREFIX = "go-keyring-encoded:";

/** One entry of the credential store, as `@napi-rs/keyring` offers it. */
export type CredentialEntry = {
  getPassword(): string | null;
  setPassword(password: string): void;
  deletePassword(): boolean;
};

type Manifest = { slot: string; parts: number; sha256: string };

/**
 * Canonical Windows Credential Manager target name shared by every Custd SDK.
 * Matches `github.com/zalando/go-keyring`, which always uses `${service}:${account}`.
 */
export function windowsCredentialTarget(service: string, account: string): string {
  return `${service}:${account}`;
}

/**
 * Wraps canonical and legacy credential entries so reads fall back to `legacy`, writes always
 * target `canonical`, and deletes remove both entries when present.
 */
export function withLegacyEntryFallback(canonical: CredentialEntry, legacy: CredentialEntry): CredentialEntry {
  return {
    getPassword: () => canonical.getPassword() ?? legacy.getPassword(),
    setPassword: (password: string) => canonical.setPassword(password),
    deletePassword: () => {
      const removedCanonical = canonical.getPassword() !== null ? canonical.deletePassword() : false;
      const removedLegacy = legacy.getPassword() !== null ? legacy.deletePassword() : false;
      return removedCanonical || removedLegacy;
    },
  };
}

/** The entries that hold one account's credential. */
export class CredentialEntries {
  readonly #open: (account: string) => CredentialEntry;
  readonly #account: string;

  constructor(open: (account: string) => CredentialEntry, account: string) {
    this.#open = open;
    this.#account = account;
  }

  /**
   * The stored credential. One whose parts are missing or do not match their checksum counts as
   * not stored: the person signs in again, which replaces it.
   */
  load(): string | undefined {
    for (let attempt = 0; attempt < LOAD_ATTEMPTS; attempt += 1) {
      const stored = this.#get(this.#account);
      if (stored === undefined) return undefined;
      const manifest = parseManifest(stored);
      if (!manifest) return stored;
      const credential = this.#join(manifest);
      if (credential !== undefined) return credential;
    }
    return undefined;
  }

  save(credential: string): void {
    if (Buffer.byteLength(credential) <= MAX_ENTRY_LENGTH) {
      this.#open(this.#account).setPassword(credential);
      this.#removeReplaced(SLOTS);
      return;
    }
    const current = parseManifest(this.#get(this.#account) ?? "");
    const [slot, replaced] = current?.slot === SLOTS[0] ? [SLOTS[1], SLOTS[0]] : SLOTS;
    const manifest = this.#writeParts(slot, credential);
    this.#open(this.#account).setPassword(JSON.stringify(manifest));
    this.#removeReplaced([replaced]);
  }

  /** Removes the credential and every part of it. */
  clear(): void {
    this.#remove(this.#open(this.#account));
    for (const slot of [...SLOTS, ...LEGACY_SLOTS]) this.#clearSlot(slot);
  }

  #join(manifest: Manifest): string | undefined {
    let encoded = "";
    for (let index = 0; index < manifest.parts; index += 1) {
      encoded += this.#get(`${this.#account}#${manifest.slot}#${index}`) ?? "";
    }
    if (checksum(encoded) !== manifest.sha256) return undefined;
    return Buffer.from(encoded, "base64").toString();
  }

  #get(account: string): string | undefined {
    const raw = this.#open(account).getPassword();
    return raw === null ? undefined : unwrapGoKeyringValue(raw);
  }

  #writeParts(slot: string, credential: string): Manifest {
    const encoded = Buffer.from(credential).toString("base64");
    const parts = Math.ceil(encoded.length / MAX_ENTRY_LENGTH);
    for (let index = 0; index < parts; index += 1) {
      const start = index * MAX_ENTRY_LENGTH;
      this.#part(slot, index).setPassword(encoded.slice(start, start + MAX_ENTRY_LENGTH));
    }
    return { slot, parts, sha256: checksum(encoded) };
  }

  /**
   * The new credential is already stored, so a failure here must not fail the sign-in; the next
   * save or clear removes what is left.
   */
  #removeReplaced(slots: readonly string[]): void {
    for (const slot of slots) {
      try {
        this.#clearSlot(slot);
      } catch {
        // Left for the next save or clear.
      }
    }
  }

  /**
   * The last part goes first, so an interrupted clear never leaves a gap that would hide the
   * remaining parts from the next one.
   */
  #clearSlot(slot: string): void {
    let count = 0;
    while (this.#part(slot, count).getPassword() !== null) count += 1;
    for (let index = count - 1; index >= 0; index -= 1) this.#remove(this.#part(slot, index));
  }

  #remove(entry: CredentialEntry): void {
    // Deleting a missing entry is an error in some stores.
    if (entry.getPassword() !== null) entry.deletePassword();
  }

  #part(slot: string, index: number): CredentialEntry {
    return this.#open(`${this.#account}#${slot}#${index}`);
  }
}

function checksum(encoded: string): string {
  return createHash("sha256").update(encoded).digest("hex");
}

/** Unwraps values written by `github.com/zalando/go-keyring` on macOS. */
function unwrapGoKeyringValue(raw: string): string {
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

function decodeHexUtf8(hex: string): string | undefined {
  if (hex.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(hex)) return undefined;
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = Number.parseInt(hex.slice(i, i + 2), 16);
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return undefined;
  }
}

function parseManifest(stored: string): Manifest | undefined {
  try {
    const value = JSON.parse(stored) as Partial<Manifest> | null;
    return value && typeof value === "object" && value.parts ? (value as Manifest) : undefined;
  } catch {
    return undefined;
  }
}
