/** The lock file of one account, or undefined when this user has no home directory. */
export declare function credentialLockPath(service: string, account: string): string | undefined;
/**
 * Takes the lock named `key` in this process and then, when a path is given, on that file.
 * Resolves with the function that releases it.
 */
export declare function lockCredential(key: string, path?: string, waitMs?: number): Promise<() => void>;
