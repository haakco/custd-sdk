/** Every submitted row must have its own result, and every accepted row its observation. */
export function validateMeasurementResults(answer, submittedRows) {
    if (answer.results.length !== submittedRows) {
        throw new Error(`custd: measurement result count ${answer.results.length} does not match submitted row count ${submittedRows}`);
    }
    answer.results.forEach((result, index) => {
        if (result.success && !result.observationUuid) {
            throw new Error(`custd: measurement result ${index} missing observationUuid`);
        }
    });
    return answer;
}
