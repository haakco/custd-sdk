import type { AppModelInput, AppModelQuantity } from "./admin-uncertainty-models.js";
import type { AppModelQuantityResult, AppModelRun } from "./measurement-uncertainty-model-runs.js";
/** Problem codes of the model routes, beside the app item codes. */
export declare const APP_MODEL_ERROR_CODES: {
    readonly versionLimit: "app_item_model_version_limit";
    readonly runMissing: "app_model_run_missing";
    readonly runInvalid: "uncertainty_model_run_invalid";
    /** The quantities reference each other in a loop; `fieldErrors` names each one in it. */
    readonly formulaCycle: "formula_cycle";
    /** Too many calculations from this caller; wait and try again. */
    readonly calculateLimited: "app_model_calculate_limited";
};
/** A new immutable version: the whole quantity list, 1 to 100 quantities. */
export type AppModelVersionCreateRequest = {
    quantities: AppModelQuantity[];
    /** Counter link tokens authorizing newly linked projects. Tokens are excluded from the saved graph. */
    counterLinks?: string[];
    note?: string;
};
/** A calculator run: some inputs set to other values, only the named outputs back. Never stored. */
export type AppModelCalculateRequest = {
    /** 0 or absent: the latest version. */
    versionNumber?: number;
    seed?: number;
    sampleCount?: number;
    inputs?: {
        name: string;
        input: AppModelInput;
    }[];
    outputs: string[];
};
export type AppModelCalculateResult = {
    modelUuid: string;
    versionNumber: number;
    seed: number;
    sampleCount: number;
    quantities: AppModelQuantityResult[] | null;
};
/**
 * One row per quantity of a run: mean, spread and percentiles, or the reason it failed. Units come
 * from the model's quantities when given. Text cells are quoted and cells a spreadsheet would read
 * as a formula are prefixed with `'`.
 */
export declare function modelRunSummaryCsv(run: Pick<AppModelRun, "quantities">, quantities?: AppModelQuantity[]): string;
