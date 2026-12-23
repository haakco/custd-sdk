import type { DataScopeCreateRequest, DataScopeGrant, DataScopeGrantQuery, DataScopeUpdateRequest } from "./admin-data-scopes.js";
export declare function validDataScopeCode(value: string): boolean;
export declare function validDataScopeName(value: string): boolean;
/** Refuses a code or name the server would refuse. */
export declare function assertDataScopeCreate(sent: DataScopeCreateRequest): DataScopeCreateRequest;
export declare function assertDataScopeUpdate(update: DataScopeUpdateRequest): DataScopeUpdateRequest;
/** Refuses a principal that is not exactly one person or one machine. */
export declare function assertDataScopePrincipal<T extends DataScopeGrantQuery>(principal: T): T;
export declare function assertDataScopeGrant(grant: DataScopeGrant): DataScopeGrant;
