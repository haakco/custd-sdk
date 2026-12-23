import { CampaignEmailCalls } from "./admin-campaign-email-calls.js";
import { importCampaignEmailContactsLists } from "./handwritten-lists.js";
import { apiPath, fillLists } from "./request.js";
export class CampaignContactCSVImportError extends Error {
    constructor(result) {
        super("custd: campaign contact CSV import refused");
        this.result = result;
        this.name = "CampaignContactCSVImportError";
    }
}
/** Campaign email, with the CSV import whose refusal names the refused rows. */
export class CampaignEmailAdminClient extends CampaignEmailCalls {
    /** `respondToImport` also returns a refused import (422), whose body holds the refused rows. */
    constructor(request, respond, respondToImport) {
        super(request, respond);
        this.respondToImport = respondToImport;
    }
    async importContactsCSV(companySlug, content) {
        const path = apiPath("/campaign-email/contacts/{companySlug}/import", { companySlug });
        const response = await this.respondToImport("POST", path, content, undefined, { "Content-Type": "text/csv" });
        const result = fillLists((await response.json()), importCampaignEmailContactsLists);
        if (response.status === 422)
            throw new CampaignContactCSVImportError(result);
        return result;
    }
}
