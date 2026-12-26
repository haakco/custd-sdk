import type { MeasurementObservationBulkResponse, MeasurementObservationInput } from "./admin-measurement-project-calls.js";
import { AdminMeasurementProjectCalls } from "./admin-measurement-project-calls.js";
import type { ApiRequester } from "./request.js";
/**
 * Admin measurement projects: create, read, configure and close a project, and feed it
 * observations, series, targets, runs, estimates, calibration exercises and decision models.
 */
export declare class AdminMeasurementNamespace {
    readonly projects: AdminMeasurementProjectNamespace;
    constructor(request: ApiRequester);
}
export declare class AdminMeasurementProjectNamespace extends AdminMeasurementProjectCalls {
    submitObservation(projectUuid: string, observation: MeasurementObservationInput): Promise<MeasurementObservationBulkResponse>;
}
