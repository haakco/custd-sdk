import { type ApiRequester, type RequestOptions } from "./request.js";
/** Tenant storage location list response. */
export type TenantStorageListResponse = {
    locations: TenantStorageLocation[];
};
/** Tenant storage location view. */
export type TenantStorageLocation = {
    id: number;
    uuid: string;
    companyId: number;
    code: string;
    isolationTier: string;
    provider: string;
    bucket: string;
    region: string;
    endpoint: string;
    rootPrefix: string;
    writeEnabled: boolean;
    validationStatus: string;
    createdAt: string;
    updatedAt: string;
    validatedAt?: string;
};
/** Storage locations a company may use. */
export declare class TenantStorageClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** Create a tenant storage location. */
    create(options?: RequestOptions): Promise<TenantStorageLocation>;
    /** List tenant storage locations. */
    list(options?: RequestOptions): Promise<TenantStorageListResponse>;
    /**
     * Get a tenant storage location.
     * @param id Tenant storage location primary key.
     */
    get(id: number, options?: RequestOptions): Promise<TenantStorageLocation>;
    /**
     * Revoke a tenant storage location.
     * @param id Tenant storage location primary key.
     */
    revoke(id: number, options?: RequestOptions): Promise<void>;
}
