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
    checkEmailAddresses(companySlug, body) {
        return this.apiRequest("POST", addressChecksPath(companySlug), body);
    }
    listInboundEmailDomains(companySlug) {
        return this.apiRequest("GET", inboundDomainsPath(companySlug));
    }
    createInboundEmailDomain(companySlug, body) {
        return this.apiRequest("POST", inboundDomainsPath(companySlug), body);
    }
    /**
     * Verifies the domain once a proven company domain covers it. Until then it returns the domain
     * unverified (no `verifiedAt`) with the company domain's `proofRecord` to publish; that is not an
     * error. A verified domain is never checked again.
     */
    verifyInboundEmailDomain(companySlug, domainId) {
        return this.apiRequest("POST", `${inboundDomainsPath(companySlug)}/${encodeURIComponent(domainId)}/verify`);
    }
    revokeInboundEmailDomain(companySlug, domainId) {
        return this.apiRequest("DELETE", `${inboundDomainsPath(companySlug)}/${encodeURIComponent(domainId)}`);
    }
    eraseInboundEmailMessages(companySlug, body) {
        return this.apiRequest("POST", `${inboundMessagesPath(companySlug)}/erase`, body);
    }
    getTrackingSettings(companySlug) {
        return this.apiRequest("GET", trackingSettingsPath(companySlug));
    }
    updateTrackingSettings(companySlug, body) {
        return this.apiRequest("PUT", trackingSettingsPath(companySlug), body);
    }
    getTrackingMetrics(companySlug, filter) {
        const params = new URLSearchParams();
        if (filter?.deliveryUuid)
            params.set("deliveryUuid", filter.deliveryUuid);
        if (filter?.runId)
            params.set("runId", filter.runId);
        if (filter?.journeyId)
            params.set("journeyId", filter.journeyId);
        return this.apiRequest("GET", withQuery(trackingMetricsPath(companySlug), params));
    }
    listMessageArchives(companySlug, filter) {
        const params = new URLSearchParams();
        if (filter?.recipient)
            params.set("recipient", filter.recipient);
        if (filter?.deliveryUuid)
            params.set("deliveryUuid", filter.deliveryUuid);
        return this.apiRequest("GET", withQuery(archivesPath(companySlug), params));
    }
    getMessageArchive(companySlug, deliveryUuid) {
        return this.apiRequest("GET", `${archivesPath(companySlug)}/${encodeURIComponent(deliveryUuid)}`);
    }
    eraseMessageArchives(companySlug, body) {
        return this.apiRequest("POST", `${archivesPath(companySlug)}/erase`, body);
    }
    listLeadScoreRules(companySlug) {
        return this.apiRequest("GET", leadScoreRulesPath(companySlug));
    }
    createLeadScoreRule(companySlug, body) {
        return this.apiRequest("POST", leadScoreRulesPath(companySlug), body);
    }
    updateLeadScoreRule(companySlug, ruleId, body) {
        return this.apiRequest("PUT", `${leadScoreRulesPath(companySlug)}/${encodeURIComponent(ruleId)}`, body);
    }
    deleteLeadScoreRule(companySlug, ruleId) {
        return this.apiRequest("DELETE", `${leadScoreRulesPath(companySlug)}/${encodeURIComponent(ruleId)}`);
    }
    listLeadScores(companySlug, filter) {
        const params = new URLSearchParams();
        if (filter?.email)
            params.set("email", filter.email);
        if (filter?.limit !== undefined)
            params.set("limit", String(filter.limit));
        return this.apiRequest("GET", withQuery(leadScoresPath(companySlug), params));
    }
    listCRMConnectors(companySlug) {
        return this.apiRequest("GET", crmConnectorsPath(companySlug));
    }
    createCRMConnector(companySlug, body) {
        return this.apiRequest("POST", crmConnectorsPath(companySlug), body);
    }
    updateCRMConnector(companySlug, connectorId, body) {
        return this.apiRequest("PUT", `${crmConnectorsPath(companySlug)}/${encodeURIComponent(connectorId)}`, body);
    }
    revokeCRMConnector(companySlug, connectorId) {
        return this.apiRequest("POST", `${crmConnectorsPath(companySlug)}/${encodeURIComponent(connectorId)}/revoke`);
    }
    queueCRMSync(companySlug, connectorId, body) {
        return this.apiRequest("POST", `${crmConnectorsPath(companySlug)}/${encodeURIComponent(connectorId)}/sync`, body);
    }
    listCRMSyncDeliveries(companySlug, connectorId, filter) {
        const params = new URLSearchParams();
        if (filter?.limit !== undefined)
            params.set("limit", String(filter.limit));
        return this.apiRequest("GET", withQuery(`${crmConnectorsPath(companySlug)}/${encodeURIComponent(connectorId)}/deliveries`, params));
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
function addressChecksPath(companySlug) {
    return `/campaign-email/address-checks/${encodeURIComponent(companySlug)}`;
}
function inboundDomainsPath(companySlug) {
    return `/campaign-email/inbound-domains/${encodeURIComponent(companySlug)}`;
}
function inboundMessagesPath(companySlug) {
    return `/campaign-email/inbound-messages/${encodeURIComponent(companySlug)}`;
}
function trackingSettingsPath(companySlug) {
    return `/campaign-email/tracking-settings/${encodeURIComponent(companySlug)}`;
}
function trackingMetricsPath(companySlug) {
    return `/campaign-email/tracking-metrics/${encodeURIComponent(companySlug)}`;
}
function archivesPath(companySlug) {
    return `/campaign-email/archives/${encodeURIComponent(companySlug)}`;
}
function leadScoreRulesPath(companySlug) {
    return `/campaign-email/lead-scoring/rules/${encodeURIComponent(companySlug)}`;
}
function leadScoresPath(companySlug) {
    return `/campaign-email/lead-scoring/scores/${encodeURIComponent(companySlug)}`;
}
function crmConnectorsPath(companySlug) {
    return `/campaign-email/crm-connectors/${encodeURIComponent(companySlug)}`;
}
function withQuery(path, params) {
    const query = params.toString();
    return query ? `${path}?${query}` : path;
}
