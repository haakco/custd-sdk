import { MeasurementCalls } from "./measurement-calls.js";
import { MeasurementPredictionReads } from "./measurement-predictions.js";
import { MeasurementProjectRuns } from "./measurement-project-runs.js";
import { MeasurementUncertaintyModelRuns } from "./measurement-uncertainty-model-runs.js";
/** Measurement reads and runs. The credential names the tenant. */
export class MeasurementClient extends MeasurementCalls {
    constructor(request) {
        super(request);
        this.predictions = new MeasurementPredictionReads(request);
        this.projects = new MeasurementProjectRuns(request);
        this.uncertaintyModels = new MeasurementUncertaintyModelRuns(request);
    }
}
