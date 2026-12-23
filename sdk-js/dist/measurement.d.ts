import { MeasurementCalls } from "./measurement-calls.js";
import { MeasurementPredictionReads } from "./measurement-predictions.js";
import { MeasurementProjectRuns } from "./measurement-project-runs.js";
import { MeasurementUncertaintyModelRuns } from "./measurement-uncertainty-model-runs.js";
import type { ApiRequester } from "./request.js";
/** Measurement reads and runs. The credential names the tenant. */
export declare class MeasurementClient extends MeasurementCalls {
    readonly predictions: MeasurementPredictionReads;
    readonly projects: MeasurementProjectRuns;
    readonly uncertaintyModels: MeasurementUncertaintyModelRuns;
    constructor(request: ApiRequester);
}
