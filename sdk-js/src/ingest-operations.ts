import { IngestOperationsCalls } from "./ingest-operations-calls.js";
import type { ApiRequester } from "./request.js";

/** The header the cleanup-job reads and cancel take their tenant from. */
export const CLEANUP_EFFECTIVE_COMPANY_HEADER = "X-Custd-Effective-Company";

/** Ingest operator surfaces. Every call is scoped to the credential's tenant unless it says otherwise. */
export class IngestOperationsClient extends IngestOperationsCalls {
  constructor(request: ApiRequester, actingCompanySlug = "") {
    super((method, path, body, options, headers) =>
      request(
        method,
        path,
        body,
        options,
        actingCompanySlug && namesTenantInHeader(method, path)
          ? { ...headers, [CLEANUP_EFFECTIVE_COMPANY_HEADER]: actingCompanySlug }
          : headers,
      ),
    );
  }
}

/** Creating a job names its tenant in the body; reading and cancelling one read it from the header only. */
function namesTenantInHeader(method: string, path: string): boolean {
  return path.startsWith("/cleanup/jobs/") || (path === "/cleanup/jobs" && method === "GET");
}
