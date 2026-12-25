import {
  type CampaignConfirmationQueued,
  type CampaignConfirmationRequest,
  type CampaignContactCSVImport,
  CampaignEmailCalls,
} from "./admin-campaign-email-calls.js";
import { importCampaignEmailContactsLists } from "./handwritten-lists.js";
import { type ApiRequester, type ApiResponder, apiPath, fillLists, type RequestOptions } from "./request.js";

export class CampaignContactCSVImportError extends Error {
  readonly name = "CampaignContactCSVImportError";

  constructor(readonly result: CampaignContactCSVImport) {
    super("custd: campaign contact CSV import refused");
  }
}

/** Campaign email, with the calls the generator cannot write. */
export class CampaignEmailAdminClient extends CampaignEmailCalls {
  /**
   * `respondToImport` also returns a refused import (422), whose body holds the refused rows. `requestRoot` sends a
   * path from the host, not below /api/v1.
   */
  constructor(
    request: ApiRequester,
    respond: ApiResponder,
    private readonly respondToImport: ApiResponder,
    private readonly requestRoot: ApiRequester,
  ) {
    super(request, respond);
  }

  /** Email one person a link to confirm campaign mail. */
  async requestConfirmation(
    companySlug: string,
    body: CampaignConfirmationRequest,
    options?: RequestOptions,
  ): Promise<CampaignConfirmationQueued> {
    const path = apiPath("/campaign-email/confirmations/{companySlug}", { companySlug });
    return this.requestRoot<CampaignConfirmationQueued>("POST", path, body, options);
  }

  async importContactsCSV(companySlug: string, content: Uint8Array): Promise<CampaignContactCSVImport> {
    const path = apiPath("/campaign-email/contacts/{companySlug}/import", { companySlug });
    const response = await this.respondToImport("POST", path, content, undefined, { "Content-Type": "text/csv" });
    const result = fillLists((await response.json()) as CampaignContactCSVImport, importCampaignEmailContactsLists);
    if (response.status === 422) throw new CampaignContactCSVImportError(result);
    return result;
  }
}
