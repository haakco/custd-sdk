import { type ApiRequester, type RequestOptions } from "./request.js";
/** Producer reservation. */
export type ProducerReservation = {
    producerSlug: string;
    parentCompanySlug: string;
    childCompanySlug: string;
    reservedAt: string;
    expiresAt: string;
    status: ProducerReservationStatus;
    maxTtlSeconds: number;
    claimedByClientId?: string;
};
/** Producer reservation claim request. */
export type ProducerReservationClaimRequest = {
    claimedByClientId: string;
};
/** Producer reservation create request. */
export type ProducerReservationCreateRequest = {
    producerSlug: string;
    ttlSeconds: number;
};
/** Producer reservation list response. */
export type ProducerReservationListResponse = {
    reservations: ProducerReservation[];
};
/** Producer reservation status. */
export type ProducerReservationStatus = "pending" | "claimed" | "released" | "expired";
/** Producer names reserved in a data space. */
export declare class ProvisioningReservationsNamespace {
    private readonly request;
    constructor(request: ApiRequester);
    /**
     * Reserve a producer slot for a data space.
     * @param slug Data space slug (child company).
     * @param parentCompanySlug Platform administrator only: parent company to act for.
     */
    reserve(slug: string, body: ProducerReservationCreateRequest, parentCompanySlug?: string, options?: RequestOptions): Promise<ProducerReservation>;
    /**
     * List producer reservations for a data space.
     * @param slug Data space slug (child company).
     * @param parentCompanySlug Platform administrator only: parent company to act for.
     */
    list(slug: string, parentCompanySlug?: string, options?: RequestOptions): Promise<ProducerReservationListResponse>;
    /**
     * Release a producer reservation.
     * @param slug Data space slug (child company).
     * @param producerSlug Producer reservation slug.
     * @param parentCompanySlug Platform administrator only: parent company to act for.
     */
    release(slug: string, producerSlug: string, parentCompanySlug?: string, options?: RequestOptions): Promise<void>;
    /**
     * Claim a pending producer reservation.
     * @param slug Data space slug (child company).
     * @param producerSlug Producer reservation slug.
     * @param parentCompanySlug Platform administrator only: parent company to act for.
     */
    claim(slug: string, producerSlug: string, body: ProducerReservationClaimRequest, parentCompanySlug?: string, options?: RequestOptions): Promise<ProducerReservation>;
}
