import { type ApiRequester, type RequestOptions } from "./request.js";
import type { CampaignEmailSelection } from "./shared-types.js";
/** Email relay. */
export type EmailRelay = {
    host: string;
    port: number;
    tlsMode: EmailRelayTlsMode;
    username: string;
    fromAddress: string;
    fromDisplayName: string;
    enabled: boolean;
    hasCredential: boolean;
    createdAt: string;
    updatedAt: string;
};
/** Email relay effective sender. */
export type EmailRelayEffectiveSender = {
    relay: EmailRelayKind;
    fromAddress: string;
    fromDisplayName: string;
    hasCredential: boolean;
};
/** Email relay effective sender relay. */
export type EmailRelayKind = "client" | "custd";
/** Email relay test send request. */
export type EmailRelayTestSendRequest = {
    recipient: string;
    campaign?: CampaignEmailSelection;
    /** Published receipt revision to test with sample purchase data. */
    receiptRevision?: string;
};
/** Email relay test send result. */
export type EmailRelayTestSendResult = {
    sender: EmailRelayEffectiveSender;
    accepted: boolean;
    messageUuid: string;
    deliveryUuids: string[];
};
/** Email relay tls mode. */
export type EmailRelayTlsMode = "starttls" | "implicit" | "none";
/** Email relay view. */
export type EmailRelayView = {
    relay: EmailRelay | null;
    effective: EmailRelayEffectiveSender;
};
/** Email relay write request. */
export type EmailRelayWriteRequest = {
    host: string;
    port: number;
    tlsMode: EmailRelayTlsMode;
    username: string;
    /** Secret: never log it. */
    password: string;
    fromAddress: string;
    /** Omitted means false. */
    enabled?: boolean;
    fromDisplayName?: string;
};
/** The mail relay a company sends through. */
export declare class EmailRelayAdminClient {
    private readonly request;
    constructor(request: ApiRequester);
    /**
     * Get a tenant's email relay and effective sender.
     * @param tenantSlug Tenant slug.
     */
    get(tenantSlug: string, options?: RequestOptions): Promise<EmailRelayView>;
    /**
     * Create or replace a tenant's email relay.
     * @param tenantSlug Tenant slug.
     */
    put(tenantSlug: string, body: EmailRelayWriteRequest, options?: RequestOptions): Promise<EmailRelay>;
    /**
     * Clear a tenant's email relay.
     * @param tenantSlug Tenant slug.
     */
    delete(tenantSlug: string, options?: RequestOptions): Promise<void>;
    /**
     * Send a test email on a tenant's effective relay.
     * @param tenantSlug Tenant slug.
     */
    testSend(tenantSlug: string, body: EmailRelayTestSendRequest, options?: RequestOptions): Promise<EmailRelayTestSendResult>;
}
