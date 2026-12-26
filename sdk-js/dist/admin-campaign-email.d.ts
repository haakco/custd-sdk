import { type CampaignConfirmationQueued, type CampaignConfirmationRequest, type CampaignContactCSVImport, CampaignEmailCalls } from "./admin-campaign-email-calls.js";
import { type ApiRequester, type ApiResponder, type RequestOptions } from "./request.js";
export declare class CampaignContactCSVImportError extends Error {
    readonly result: CampaignContactCSVImport;
    readonly name = "CampaignContactCSVImportError";
    constructor(result: CampaignContactCSVImport);
}
/** Campaign email, with the calls the generator cannot write. */
export declare class CampaignEmailAdminClient extends CampaignEmailCalls {
    private readonly respondToImport;
    private readonly requestRoot;
    /**
     * `respondToImport` also returns a refused import (422), whose body holds the refused rows. `requestRoot` sends a
     * path from the host, not below /api/v1.
     */
    constructor(request: ApiRequester, respond: ApiResponder, respondToImport: ApiResponder, requestRoot: ApiRequester);
    /** Email one person a link to confirm campaign mail. */
    requestConfirmation(companySlug: string, body: CampaignConfirmationRequest, options?: RequestOptions): Promise<CampaignConfirmationQueued>;
    importContactsCSV(companySlug: string, content: Uint8Array): Promise<CampaignContactCSVImport>;
}
