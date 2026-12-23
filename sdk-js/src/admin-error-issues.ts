import { ErrorIssueCalls } from "./admin-error-issue-calls.js";
import { type ApiRequester, type ApiResponder, apiPath, type RequestOptions } from "./request.js";

/** Grouped error issues, linked app-environment settings, source maps, release commits and exports. */
export class ErrorIssueAdminClient extends ErrorIssueCalls {
  constructor(
    request: ApiRequester,
    private readonly respond: ApiResponder,
  ) {
    super(request);
  }

  /** Reads a finished export's CSV or JSON file. */
  async downloadErrorIssueExport(
    exportUuid: string,
    companySlug?: string,
    options?: RequestOptions,
  ): Promise<Uint8Array> {
    const path = apiPath("/error-issues/exports/{exportUuid}/download", { exportUuid }, { companySlug });
    const response = await this.respond("GET", path, undefined, options);
    return new Uint8Array(await response.arrayBuffer());
  }
}
