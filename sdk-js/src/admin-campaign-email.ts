import { type CampaignContactCSVImport, CampaignEmailCalls } from "./admin-campaign-email-calls.js";
import { importCampaignEmailContactsLists } from "./handwritten-lists.js";
import { type ApiRequester, type ApiResponder, apiPath, fillLists } from "./request.js";

export class CampaignContactCSVImportError extends Error {
  readonly name = "CampaignContactCSVImportError";

  constructor(readonly result: CampaignContactCSVImport) {
    super("custd: campaign contact CSV import refused");
  }
}

/** Campaign email, with the CSV import whose refusal names the refused rows. */
export class CampaignEmailAdminClient extends CampaignEmailCalls {
  /** `respondToImport` also returns a refused import (422), whose body holds the refused rows. */
  constructor(
    request: ApiRequester,
    respond: ApiResponder,
    private readonly respondToImport: ApiResponder,
  ) {
    super(request, respond);
  }

  async importContactsCSV(companySlug: string, content: Uint8Array): Promise<CampaignContactCSVImport> {
    const path = apiPath("/campaign-email/contacts/{companySlug}/import", { companySlug });
    const response = await this.respondToImport("POST", path, content, undefined, { "Content-Type": "text/csv" });
    const result = fillLists((await response.json()) as CampaignContactCSVImport, importCampaignEmailContactsLists);
    if (response.status === 422) throw new CampaignContactCSVImportError(result);
    return result;
  }
}
