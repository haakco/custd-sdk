import { type ClientSetupApplyResponse, ClientSetupCalls, type ClientSetupManifest, type ClientSetupReadinessResponse } from "./admin-client-setup-calls.js";
import type { RequestOptions } from "./request.js";
export type ClientSetupApplyOptions = RequestOptions & {
    idempotencyKey: string;
};
export type ClientSetupApplyAndWaitOptions = ClientSetupApplyOptions & {
    timeoutMs?: number;
    intervalMs?: number;
};
export type ClientSetupApplyAndWaitResult = {
    apply: ClientSetupApplyResponse;
    readiness: ClientSetupReadinessResponse;
};
export declare class ClientSetupClient extends ClientSetupCalls {
    applyAndWait(tenantSlug: string, manifest: ClientSetupManifest, options: ClientSetupApplyAndWaitOptions): Promise<ClientSetupApplyAndWaitResult>;
}
