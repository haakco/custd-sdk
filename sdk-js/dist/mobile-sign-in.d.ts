import { NativeSession, type NativeSessionConfig, type NativeTokenStore } from "./native-session.js";
/** What the SDK needs of `expo-web-browser`. */
export type AuthBrowser = {
    openAuthSessionAsync(url: string, redirectUrl: string, options?: {
        preferEphemeralSession?: boolean;
    }): Promise<{
        type: string;
        url?: string;
    }>;
};
/** What the SDK needs of `expo-crypto`. */
export type MobileCrypto = {
    getRandomBytesAsync(byteCount: number): Promise<Uint8Array>;
    digest(algorithm: string, data: Uint8Array): Promise<ArrayBuffer>;
};
/** What the SDK needs of `expo-secure-store`. */
export type SecureItems = {
    getItemAsync(key: string): Promise<string | null>;
    setItemAsync(key: string, value: string): Promise<void>;
    deleteItemAsync(key: string): Promise<void>;
};
/** The person closed the sign-in browser. */
export declare class SignInCancelledError extends Error {
    constructor();
}
export type AppSignInConfig = NativeSessionConfig & {
    /** One of the redirect addresses the app declares, such as `myapp://callback`. */
    redirectUri: string;
    browser: AuthBrowser;
    crypto: MobileCrypto;
};
/** A hosted app's signed-in session on a phone. */
export declare class AppSignIn extends NativeSession {
    #private;
    constructor(config: AppSignInConfig);
    /** Reads the app's discovery document and opens its session. */
    static open(appOrigin: string, options: Omit<AppSignInConfig, "native">): Promise<AppSignIn>;
    /**
     * Resolves with an access token: from the stored login when it can be refreshed, otherwise after
     * the person signs in in the system browser. Calls made meanwhile share the one sign-in.
     */
    signIn(): Promise<string>;
}
/**
 * Keeps tokens in the phone's secure store (`expo-secure-store`). A save writes the parts beside the
 * old ones and then replaces the manifest, so an interrupted save leaves the old login or the new one.
 */
export declare function secureTokenStore(items: SecureItems, prefix?: string): NativeTokenStore;
