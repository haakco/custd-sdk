import { type ApiRequester, type RequestOptions } from "./request.js";
import type { ProducerProvisionCreate, ProvisionedProducerCredentials } from "./shared-types.js";
/** Producer provision list response. */
export type ProducerProvisionListResponse = {
    producers: ProducerProvisionPublicClient[];
};
/** Producer provision public client. */
export type ProducerProvisionPublicClient = {
    clientId: string;
    companySlug: string;
    producerSlug: string;
    scopes: string[];
    allowedEnvironments: string[];
    displayName?: string;
    environment?: string;
};
/** Producer secret rotation response. */
export type ProducerSecretRotation = {
    baseUrl: string;
    tokenUrl: string;
    audience: string;
    clientId: string;
    /** Secret: never log it. */
    clientSecret: string;
};
/** Producer signing keys response. */
export type ProducerSigningKeys = {
    clientId: string;
    companySlug: string;
    publicKeys: string[];
    keyFingerprints: string[];
};
/** Producer signing keys update request. */
export type ProducerSigningKeysUpdate = {
    publicKeys: string[];
};
/** Event producers and their credentials. A client secret is returned only on create and rotate: store it and
 * never log it. */
export declare class ProvisioningProducerNamespace {
    private readonly request;
    constructor(request: ApiRequester);
    /** Create a producer. */
    provision(body: ProducerProvisionCreate, options?: RequestOptions): Promise<ProvisionedProducerCredentials>;
    /** List producers. */
    list(companySlug?: string, options?: RequestOptions): Promise<ProducerProvisionListResponse>;
    /**
     * Get a producer.
     * @param clientId Producer client identifier.
     */
    get(clientId: string, options?: RequestOptions): Promise<ProducerProvisionPublicClient>;
    /** Revoke a producer. */
    revoke(clientId: string, options?: RequestOptions): Promise<void>;
    /** Update a producer source environment. */
    updateEnvironment(clientId: string, environment: string, allowedEnvironments?: string[], options?: RequestOptions): Promise<ProducerProvisionPublicClient>;
    /**
     * Rotate producer secret.
     * @param clientId Producer client identifier.
     */
    rotateSecret(clientId: string, options?: RequestOptions): Promise<ProducerSecretRotation>;
    /** Get a producer's signing keys. */
    getSigningKeys(clientId: string, options?: RequestOptions): Promise<ProducerSigningKeys>;
    /** Set a producer's signing keys. */
    setSigningKeys(clientId: string, body: ProducerSigningKeysUpdate, options?: RequestOptions): Promise<ProducerSigningKeys>;
}
