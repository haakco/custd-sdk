/**
 * Campaign email: published revisions and their rendering, scheduled runs, recipient permission, and
 * the email journeys that contacts follow.
 */
export class CampaignContactCSVImportError extends Error {
    constructor(result) {
        super("custd: campaign contact CSV import refused");
        this.result = result;
        this.name = "CampaignContactCSVImportError";
    }
}
export class CampaignEmailAdminClient {
    constructor(request, apiRequest, csvRequest) {
        this.request = request;
        this.apiRequest = apiRequest;
        this.csvRequest = csvRequest;
    }
    getSignupForm(companySlug) {
        return this.apiRequest("GET", signupFormPath(companySlug));
    }
    setSignupForm(companySlug, enabled) {
        return this.apiRequest("PUT", signupFormPath(companySlug), { enabled });
    }
    listAudienceLists(companySlug) {
        return this.apiRequest("GET", audienceListsPath(companySlug));
    }
    createAudienceList(companySlug, body) {
        return this.apiRequest("POST", audienceListsPath(companySlug), body);
    }
    listAudienceSegments(companySlug) {
        return this.apiRequest("GET", `${contactsPath(companySlug)}/segments`);
    }
    createAudienceSegment(companySlug, body) {
        return this.apiRequest("POST", `${contactsPath(companySlug)}/segments`, body);
    }
    listContactFields(companySlug) {
        return this.apiRequest("GET", `${contactsPath(companySlug)}/fields`);
    }
    createContactField(companySlug, body) {
        return this.apiRequest("POST", `${contactsPath(companySlug)}/fields`, body);
    }
    upsertContactProfile(companySlug, body) {
        return this.apiRequest("PUT", contactsPath(companySlug), body);
    }
    getContactProfile(companySlug, profileId) {
        return this.apiRequest("GET", `${contactsPath(companySlug)}/profiles/${encodeURIComponent(profileId)}`);
    }
    async importContactsCSV(companySlug, content) {
        const response = await this.requestCSV("POST", `${contactsPath(companySlug)}/import`, content);
        const payload = (await response.json());
        const result = { ...payload, refusals: payload.refusals ?? [] };
        if (response.status === 422)
            throw new CampaignContactCSVImportError(result);
        return result;
    }
    async exportContactsCSV(companySlug, after = "") {
        const suffix = after === "" ? "" : `?after=${encodeURIComponent(after)}`;
        const response = await this.requestCSV("GET", `${contactsPath(companySlug)}/export${suffix}`);
        return {
            content: new Uint8Array(await response.arrayBuffer()),
            nextAfter: response.headers.get("x-custd-next-cursor") ?? "",
        };
    }
    requestCSV(method, path, body) {
        if (!this.csvRequest)
            throw new Error("custd: campaign contact CSV requires the CustdClient transport");
        return this.csvRequest(method, path, body);
    }
    createRevision(body, companySlug) {
        return this.request("POST", scoped("/campaign-email-revisions", companySlug), body);
    }
    getRevision(revision, companySlug) {
        return this.request("GET", scoped(revisionPath(revision), companySlug));
    }
    renderRevision(revision, body) {
        return this.request("POST", `${revisionPath(revision)}/render`, body);
    }
    previewRevision(revision, body, companySlug) {
        return this.request("POST", scoped(`${revisionPath(revision)}/preview`, companySlug), body);
    }
    startRun(body, companySlug) {
        return this.run("POST", "/campaign-email-runs", companySlug, body);
    }
    getRun(runId, companySlug) {
        return this.run("GET", runPath(runId), companySlug);
    }
    cancelRun(runId, companySlug) {
        return this.run("POST", `${runPath(runId)}/cancel`, companySlug);
    }
    checkPermission(body, companySlug) {
        return this.request("POST", scoped("/campaign-email-permissions/check", companySlug), body);
    }
    confirmPermission(body, companySlug) {
        return this.request("POST", scoped("/campaign-email-permissions/confirm", companySlug), body);
    }
    withdrawPermission(body, companySlug) {
        return this.request("POST", scoped("/campaign-email-permissions/withdraw", companySlug), body);
    }
    listNewsletters(companySlug) {
        return this.apiRequest("GET", newslettersPath(companySlug));
    }
    /** Sends a newsletter to the confirmed subscribers of a list or segment. */
    scheduleNewsletter(companySlug, body) {
        return this.apiRequest("POST", newslettersPath(companySlug), body);
    }
    /** Stops the emails that have not been handed over yet. */
    cancelNewsletter(companySlug, newsletterId) {
        return this.apiRequest("POST", `${newslettersPath(companySlug)}/${encodeURIComponent(newsletterId)}/cancel`);
    }
    listJourneys(companySlug) {
        return this.apiRequest("GET", journeysPath(companySlug));
    }
    /** Adds a journey. It stays stopped until runJourney starts it. */
    createJourney(companySlug, body) {
        return this.apiRequest("POST", journeysPath(companySlug), body);
    }
    /** Gives a journey a new version. */
    saveJourney(companySlug, journeyId, body) {
        return this.apiRequest("PUT", `${journeysPath(companySlug)}/${encodeURIComponent(journeyId)}`, body);
    }
    /** Starts, resumes or pauses a journey. */
    runJourney(companySlug, journeyId, body) {
        return this.apiRequest("PUT", `${journeysPath(companySlug)}/${encodeURIComponent(journeyId)}/running`, body);
    }
    /**
     * Reports what a contact did in your application. A client using a machine credential with
     * events.write can call it, and repeating an event id is safe.
     */
    recordContactEvent(companySlug, body) {
        return this.apiRequest("POST", `${contactsPath(companySlug)}/events`, body);
    }
    async run(method, path, companySlug, body) {
        const status = await this.request(method, scoped(path, companySlug), body);
        return { ...status, deliveries: status.deliveries ?? [] };
    }
}
function revisionPath(revision) {
    return `/campaign-email-revisions/${encodeURIComponent(revision)}`;
}
function runPath(runId) {
    return `/campaign-email-runs/${encodeURIComponent(runId)}`;
}
function signupFormPath(companySlug) {
    return `/campaign-email/signup-forms/${encodeURIComponent(companySlug)}`;
}
function audienceListsPath(companySlug) {
    return `/campaign-email/audience-lists/${encodeURIComponent(companySlug)}`;
}
function scoped(path, companySlug) {
    return companySlug ? `${path}?companySlug=${encodeURIComponent(companySlug)}` : path;
}
function newslettersPath(companySlug) {
    return `/campaign-email/newsletters/${encodeURIComponent(companySlug)}`;
}
function journeysPath(companySlug) {
    return `/campaign-email/journeys/${encodeURIComponent(companySlug)}`;
}
function contactsPath(companySlug) {
    return `/campaign-email/contacts/${encodeURIComponent(companySlug)}`;
}
