import type { ClientSetupManifest, ClientSetupOAuthPurposeProfile } from "./admin-client-setup-calls.js";
export declare const clientSetupPurposeProfiles: readonly ClientSetupOAuthPurposeProfile[];
export declare function validateClientSetupManifest(manifest: ClientSetupManifest): ClientSetupManifest;
