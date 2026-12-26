import { CampaignEmailCalls, } from "./admin-campaign-email-calls.js";
import { importCampaignEmailContactsLists } from "./handwritten-lists.js";
import { apiPath, fillLists } from "./request.js";
export class CampaignContactCSVImportError extends Error {
    constructor(result) {
        super("custd: campaign contact CSV import refused");
        this.result = result;
        this.name = "CampaignContactCSVImportError";
    }
}
/** Campaign email, with the calls the generator cannot write. */
export class CampaignEmailAdminClient extends CampaignEmailCalls {
    /**
     * `respondToImport` also returns a refused import (422), whose body holds the refused rows. `requestRoot` sends a
     * path from the host, not below /api/v1.
     */
    constructor(request, respond, respondToImport, requestRoot) {
        super(request, respond);
        this.respondToImport = respondToImport;
        this.requestRoot = requestRoot;
    }
    /** Email one person a link to confirm campaign mail. */
    async requestConfirmation(companySlug, body, options) {
        const path = apiPath("/campaign-email/confirmations/{companySlug}", { companySlug });
        return this.requestRoot("POST", path, body, options);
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
