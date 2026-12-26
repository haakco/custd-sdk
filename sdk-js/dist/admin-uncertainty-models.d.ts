import { type ApiRequester, type RequestOptions } from "./request.js";
import type { AppModelInputSource } from "./shared-types.js";
/** Copy model request. */
export type AppModelCopyRequest = {
    name?: string;
    versionNumber?: number;
};
/** Create model request. */
export type AppModelCreate = {
    name: string;
    description?: string;
    note?: string;
    quantities?: AppModelQuantity[];
};
/** Create version request. */
export type UncertaintyModelVersionCreate = {
    /** 1 to 100 items. */
    quantities: AppModelQuantity[];
    note?: string;
};
/** Input. */
export type AppModelInput = {
    shape: "point";
    value: number;
} | {
    shape: "range";
    low: number;
    high: number;
    distribution: AppModelRangeDistribution;
} | {
    shape: "proportion";
    successes: number;
    trials: number;
} | {
    shape: "samples";
    samples: number[];
} | {
    shape: "bound";
    source: AppModelInputSource;
};
/** Input distribution. */
export declare const APP_MODEL_RANGE_DISTRIBUTIONS: {
    readonly normal: "normal";
    readonly lognormal: "lognormal";
    readonly uniform: "uniform";
};
/** Input distribution. */
export type AppModelRangeDistribution = (typeof APP_MODEL_RANGE_DISTRIBUTIONS)[keyof typeof APP_MODEL_RANGE_DISTRIBUTIONS];
/** Input shape. */
export declare const APP_MODEL_INPUT_SHAPES: {
    readonly point: "point";
    readonly range: "range";
    readonly proportion: "proportion";
    readonly samples: "samples";
    readonly bound: "bound";
};
/** Input shape. */
export type AppModelInputShape = (typeof APP_MODEL_INPUT_SHAPES)[keyof typeof APP_MODEL_INPUT_SHAPES];
/** admin, app (hosted apps' items) or all; at most 500 each. */
export type UncertaintyModelSource = "all" | "admin" | "app";
/** Model. */
export type UncertaintyModelSummary = {
    modelUuid: string;
    name: string;
    description: string;
    latestVersion: number;
    createdAt: string;
    updatedAt: string;
};
/** Model detail. */
export type AppUncertaintyModel = {
    modelUuid: string;
    name: string;
    description: string;
    latestVersion: number;
    createdAt: string;
    updatedAt: string;
    queuedRunFailure?: AppModelQueuedRunFailure;
    version?: AppModelVersion;
};
/** Model list. */
export type UncertaintyModelList = {
    models: UncertaintyModelSummary[];
};
/** Quantity. */
export type AppModelQuantity = {
    name: string;
    description?: string;
    unit?: string;
} & ({
    kind: "input";
    input: AppModelInput;
} | {
    kind: "formula";
    formula: string;
});
/** Quantity kind. */
export declare const APP_MODEL_QUANTITY_KINDS: {
    readonly input: "input";
    readonly formula: "formula";
};
/** Quantity kind. */
export type AppModelQuantityKind = (typeof APP_MODEL_QUANTITY_KINDS)[keyof typeof APP_MODEL_QUANTITY_KINDS];
/** Queued run failure. */
export type AppModelQueuedRunFailure = {
    error: string;
    failedAt: string;
    attempts: number;
};
/** Version. */
export type AppModelVersion = {
    versionUuid: string;
    versionNumber: number;
    note: string;
    quantities: AppModelQuantity[];
    createdAt: string;
};
/** Version list. */
export type UncertaintyModelVersionList = {
    versions: UncertaintyModelVersionSummary[];
};
/** Version summary. */
export type UncertaintyModelVersionSummary = {
    versionUuid: string;
    versionNumber: number;
    note: string;
    quantityCount: number;
    createdAt: string;
};
/** Uncertainty models and their versions. */
export declare class UncertaintyModelAdminClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** Create an uncertainty model, with version 1 when quantities are given. */
    create(body: AppModelCreate, companySlug?: string, options?: RequestOptions): Promise<AppUncertaintyModel>;
    /**
     * List the tenant's uncertainty models.
     * @param source admin, app (hosted apps' items) or all; at most 500 each. Default all.
     */
    list(source?: UncertaintyModelSource, companySlug?: string, options?: RequestOptions): Promise<UncertaintyModelList>;
    /**
     * Get an uncertainty model with its latest version.
     * @param modelUuid Uncertainty model UUID.
     */
    get(modelUuid: string, companySlug?: string, options?: RequestOptions): Promise<AppUncertaintyModel>;
    /**
     * Delete an uncertainty model with its versions and runs; an app item's model is deleted with its item.
     * @param modelUuid Uncertainty model UUID.
     */
    delete(modelUuid: string, companySlug?: string, options?: RequestOptions): Promise<void>;
    /**
     * Copy one version of an uncertainty model into a new model.
     * @param modelUuid Uncertainty model UUID to copy from.
     */
    copy(modelUuid: string, body?: AppModelCopyRequest, companySlug?: string, options?: RequestOptions): Promise<AppUncertaintyModel>;
    /**
     * Save a new immutable version of an uncertainty model.
     * @param modelUuid Uncertainty model UUID.
     */
    createVersion(modelUuid: string, body: UncertaintyModelVersionCreate, companySlug?: string, options?: RequestOptions): Promise<AppModelVersion>;
    /**
     * List an uncertainty model's versions, newest first.
     * @param modelUuid Uncertainty model UUID.
     */
    listVersions(modelUuid: string, companySlug?: string, options?: RequestOptions): Promise<UncertaintyModelVersionList>;
    /**
     * Get one version of an uncertainty model.
     * @param modelUuid Uncertainty model UUID.
     * @param versionNumber Version number, from 1. At least 1.
     */
    getVersion(modelUuid: string, versionNumber: number, companySlug?: string, options?: RequestOptions): Promise<AppModelVersion>;
}
