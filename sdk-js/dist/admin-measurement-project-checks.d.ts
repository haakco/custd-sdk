import type { MeasurementObservationBulkResponse } from "./admin-measurement-project-calls.js";
/** Every submitted row must have its own result, and every accepted row its observation. */
export declare function validateMeasurementResults(answer: MeasurementObservationBulkResponse, submittedRows: number): MeasurementObservationBulkResponse;
