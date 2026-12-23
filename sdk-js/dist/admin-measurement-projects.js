import { AdminMeasurementProjectCalls } from "./admin-measurement-project-calls.js";
/**
 * Admin measurement projects: create, read, configure and close a project, and feed it
 * observations, series, targets, runs, estimates, calibration exercises and decision models.
 */
export class AdminMeasurementNamespace {
    constructor(request) {
        this.projects = new AdminMeasurementProjectNamespace(request);
    }
}
export class AdminMeasurementProjectNamespace extends AdminMeasurementProjectCalls {
    submitObservation(projectUuid, observation) {
        return this.submitObservations(projectUuid, { rows: [observation] });
    }
}
