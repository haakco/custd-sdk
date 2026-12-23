import { type ApiRequester, type RequestOptions } from "./request.js";
import type { MachineAccessArea } from "./shared-types.js";
/** Machine access area setting. */
export type MachineAccessAreaSetting = {
    area: MachineAccessArea;
    /** Only a machine's own setting can be inherit, which leaves the area to the company's setting. */
    state: MachineAccessState;
};
/** Only a machine's own setting can be inherit, which leaves the area to the company's setting. */
export declare const MACHINE_ACCESS_STATES: {
    readonly allowed: "allowed";
    readonly blocked: "blocked";
    readonly inherit: "inherit";
};
/** Only a machine's own setting can be inherit, which leaves the area to the company's setting. */
export type MachineAccessState = (typeof MACHINE_ACCESS_STATES)[keyof typeof MACHINE_ACCESS_STATES];
/** Machine access company policy. */
export type MachineAccessCompanyPolicy = {
    companySlug: string;
    allowSupportAutomation: boolean;
    areas: MachineAccessAreaSetting[];
};
/** Machine access company update request. */
export type MachineAccessCompanyUpdateRequest = {
    allowSupportAutomation?: boolean;
    areas?: MachineAccessAreaSetting[];
};
/** Machine access effective. */
export type MachineAccessEffective = {
    companySlug: string;
    clientId: string;
    scopes: string[];
    allowedAreas: number;
    totalAreas: number;
    areas: MachineAccessEffectiveArea[];
};
/** Machine access effective area. */
export type MachineAccessEffectiveArea = {
    area: MachineAccessArea;
    allowed: boolean;
    decidedBy: MachineAccessDecidedBy;
    companyState: MachineAccessCompanyState;
    machineState: MachineAccessState;
};
/** Machine access effective area company state. */
export type MachineAccessCompanyState = "allowed" | "blocked";
/** Machine access effective area decided by. */
export declare const MACHINE_ACCESS_DECIDED_BY: {
    readonly company: "company";
    readonly machine: "machine";
    readonly scope: "scope";
};
/** Machine access effective area decided by. */
export type MachineAccessDecidedBy = (typeof MACHINE_ACCESS_DECIDED_BY)[keyof typeof MACHINE_ACCESS_DECIDED_BY];
/** Machine access machine policy. */
export type MachineAccessMachinePolicy = {
    companySlug: string;
    clientId: string;
    areas: MachineAccessAreaSetting[];
};
/** Machine access machine update request. */
export type MachineAccessMachineUpdateRequest = {
    areas: MachineAccessAreaSetting[];
};
/** What machine clients may reach. */
export declare class MachineAccessAdminClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** Get the company machine access policy. */
    get(companySlug?: string, options?: RequestOptions): Promise<MachineAccessCompanyPolicy>;
    /** Change the company machine access policy. */
    update(body: MachineAccessCompanyUpdateRequest, companySlug?: string, options?: RequestOptions): Promise<MachineAccessCompanyPolicy>;
    /**
     * Get one machine's access override.
     * @param clientId OAuth client ID of the machine.
     */
    getOverride(clientId: string, options?: RequestOptions): Promise<MachineAccessMachinePolicy>;
    /**
     * Change one machine's access override.
     * @param clientId OAuth client ID of the machine.
     */
    updateOverride(clientId: string, body: MachineAccessMachineUpdateRequest, options?: RequestOptions): Promise<MachineAccessMachinePolicy>;
    /**
     * Get one machine's effective access.
     * @param clientId OAuth client ID of the machine.
     */
    getEffective(clientId: string, options?: RequestOptions): Promise<MachineAccessEffective>;
}
