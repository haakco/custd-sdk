import { type ApiRequester, type RequestOptions } from "./request.js";
import type { ProducerProvisionCreate, ProvisionedProducerCredentials } from "./shared-types.js";
/** Provisions managed audit logging. */
export declare class ManagedAuditAdminClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** Provision managed audit producer. */
    provisionProducer(body: ProducerProvisionCreate, options?: RequestOptions): Promise<ProvisionedProducerCredentials>;
}
