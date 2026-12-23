import { type CampaignContactCSVImport, CampaignEmailCalls } from "./admin-campaign-email-calls.js";
import { type ApiRequester, type ApiResponder } from "./request.js";
export declare class CampaignContactCSVImportError extends Error {
    readonly result: CampaignContactCSVImport;
    readonly name = "CampaignContactCSVImportError";
    constructor(result: CampaignContactCSVImport);
}
/** Campaign email, with the CSV import whose refusal names the refused rows. */
export declare class CampaignEmailAdminClient extends CampaignEmailCalls {
    private readonly respondToImport;
    /** `respondToImport` also returns a refused import (422), whose body holds the refused rows. */
    constructor(request: ApiRequester, respond: ApiResponder, respondToImport: ApiResponder);
    importContactsCSV(companySlug: string, content: Uint8Array): Promise<CampaignContactCSVImport>;
}
