import { IngestOperationsCalls } from "./ingest-operations-calls.js";
import { type ApiRequester } from "./request.js";
export { EFFECTIVE_COMPANY_HEADER as CLEANUP_EFFECTIVE_COMPANY_HEADER } from "./request.js";
/** Ingest operator surfaces. Every call is scoped to the credential's tenant unless it says otherwise. */
export declare class IngestOperationsClient extends IngestOperationsCalls {
    /** The calls that take their company in a header use the acting company unless the call names another. */
    constructor(request: ApiRequester, actingCompanySlug?: string);
}
