import { type ApiRequester, type RequestOptions } from "./request.js";
/** Measurement overview area. */
export type MeasurementOverviewArea = {
    key: string;
    title: string;
    state: string;
    headline: string;
    value: string;
    detail: string;
    widgetKind: string;
    points?: MeasurementOverviewPoint[];
    provenance?: string;
};
/** Measurement overview point. */
export type MeasurementOverviewPoint = {
    label: string;
    value: string;
};
/** Measurement overview response. */
export type MeasurementOverview = {
    /** UTC generation time in RFC 3339 format. */
    generatedAt: string;
    tenant: MeasurementOverviewTenant;
    areas: MeasurementOverviewArea[];
};
/** Measurement overview tenant. */
export type MeasurementOverviewTenant = {
    companySlug: string;
    label: string;
};
/** What is measured, at a glance. */
export declare class MeasurementCalls {
    protected readonly request: ApiRequester;
    constructor(request: ApiRequester);
    /** Get measurement overview. */
    overview(options?: RequestOptions): Promise<MeasurementOverview>;
}
