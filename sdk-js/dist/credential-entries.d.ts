/** One entry of the credential store, as `@napi-rs/keyring` offers it. */
export type CredentialEntry = {
    getPassword(): string | null;
    setPassword(password: string): void;
    deletePassword(): boolean;
};
/**
 * Canonical Windows Credential Manager target name shared by every Custd SDK.
 * Matches `github.com/zalando/go-keyring`, which always uses `${service}:${account}`.
 */
export declare function windowsCredentialTarget(service: string, account: string): string;
/**
 * Wraps canonical and legacy credential entries so reads fall back to `legacy`, writes always
 * target `canonical`, and deletes remove both entries when present.
 */
export declare function withLegacyEntryFallback(canonical: CredentialEntry, legacy: CredentialEntry): CredentialEntry;
/** The entries that hold one account's credential. */
export declare class CredentialEntries {
    #private;
    constructor(open: (account: string) => CredentialEntry, account: string);
    /**
     * The stored credential. One whose parts are missing or do not match their checksum counts as
     * not stored: the person signs in again, which replaces it.
     */
    load(): string | undefined;
    save(credential: string): void;
    /** Removes the credential and every part of it. */
    clear(): void;
}
