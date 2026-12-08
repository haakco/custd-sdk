/** Problem codes app hosting answers with, beyond the generic ones. */
export const APP_HOSTING_PROBLEM_CODES = {
    /** A removal whose confirmation does not name the environment it removes; nothing was removed. */
    removalNotConfirmed: "removal_not_confirmed",
    /** A first declaration past the company's environment limit. */
    environmentLimitReached: "environment_limit_reached",
    /** An environment limit outside 0 to 100. */
    invalidLimit: "invalid_limit",
    /** An export of an app that has no database. */
    noDatabase: "no_database",
    /** Hosting's refusal of an export or download, in its words. */
    databaseExportRefused: "database_export_refused",
    /** A download of an export the app does not have. */
    databaseExportNotFound: "database_export_not_found",
};
/** A project environment's server-side app: declaration, deploys, removal, read-back and GitHub. */
export class AppHostingClient {
    constructor(request) {
        this.request = request;
    }
    declare(env, declaration, options) {
        return this.request("PUT", `${appHostingPath(env)}/declaration`, declaration, options);
    }
    /** The company's server-side apps. */
    list(companySlug, options) {
        return this.request("GET", appHostingCompanyPath(companySlug), undefined, options);
    }
    /** The company's GitHub connection, so a client without a browser callback can select a repository. */
    gitHub(env, options) {
        return this.request("GET", `${appHostingPath(env)}/github`, undefined, options);
    }
    /** The latest declared revision. */
    declaration(env, options) {
        return this.request("GET", `${appHostingPath(env)}/declaration`, undefined, options);
    }
    /**
     * Writes the value of a secret the latest declaration names. The value goes to the app's secret
     * store and no call returns it. Accepted once the app's status is secrets_required or it runs its
     * latest declaration.
     */
    setSecret(env, name, value, options) {
        const secret = name.trim();
        if (!secret)
            throw new Error("custd: app hosting secret needs a name");
        const body = { value };
        return this.request("PUT", `${appHostingPath(env)}/secrets/${encodeURIComponent(secret)}`, body, options);
    }
    /**
     * Issues the app's server a new Custd credential and writes it into the server's reserved CUSTD_*
     * secrets; it is never returned. Calling it again rotates the credential. A machine credential
     * names the platform user it acts for with options.owningUserUuid.
     */
    giveServerCredential(env, options) {
        return this.request("POST", `${appHostingPath(env)}/server-credential`, undefined, options);
    }
    /** Schedules a build of the selected repository's default branch. */
    deploy(env, options) {
        return this.request("POST", `${appHostingPath(env)}/deploys`, undefined, options);
    }
    /**
     * Schedules removal of the app server, database and bucket. confirm must name the project
     * environment's UUID again, so a caller names what it removes; any other value is refused with
     * removal_not_confirmed. The receipt arrives on a later status once Hosting accepts the removal.
     */
    remove(env, confirm, options) {
        const confirmation = confirm.trim();
        if (!confirmation)
            throw new Error("custd: app hosting removal needs the project environment UUID as its confirmation");
        return this.request("DELETE", `${appHostingPath(env)}?confirm=${encodeURIComponent(confirmation)}`, undefined, options);
    }
    /** How many server-side app environments the company may hold and holds. */
    environmentLimit(companySlug, options) {
        return this.request("GET", appHostingLimitPath(companySlug), undefined, options);
    }
    /** Changes the company's limit. Only a Custd platform operator may. */
    setEnvironmentLimit(companySlug, input, options) {
        return this.request("PUT", appHostingLimitPath(companySlug), input, options);
    }
    /** Asks for an export of the app's live database, as the owner does before removal. */
    requestDatabaseExport(env, options) {
        return this.request("POST", `${appHostingPath(env)}/database-exports`, undefined, options);
    }
    /** The app's database exports, without links. */
    databaseExports(env, options) {
        return this.request("GET", `${appHostingPath(env)}/database-exports`, undefined, options);
    }
    /** A short-lived link to one finished export. */
    downloadDatabaseExport(env, exportId, options) {
        const id = exportId.trim();
        if (!id)
            throw new Error("custd: app hosting export download needs an export id");
        return this.request("POST", `${appHostingPath(env)}/database-exports/${encodeURIComponent(id)}/download`, undefined, options);
    }
    /** The app's own domains. */
    domains(env, options) {
        return this.request("GET", `${appHostingPath(env)}/domains`, undefined, options);
    }
    /** Adds a domain and returns the DNS record that proves its ownership. */
    addDomain(env, input, options) {
        return this.request("POST", `${appHostingPath(env)}/domains`, input, options);
    }
    /** Checks a domain's DNS. Call it after each DNS change. */
    checkDomain(env, domainId, options) {
        return this.request("POST", `${appHostingDomainPath(env, domainId)}/check`, undefined, options);
    }
    /** Makes a ready domain the server's main address. */
    makeDomainMain(env, domainId, options) {
        return this.request("POST", `${appHostingDomainPath(env, domainId)}/main`, undefined, options);
    }
    /** Stops sign-in on the domain at once and starts removing it. */
    removeDomain(env, domainId, options) {
        return this.request("DELETE", appHostingDomainPath(env, domainId), undefined, options);
    }
    status(env, options) {
        return this.request("GET", `${appHostingPath(env)}/status`, undefined, options);
    }
    logs(env, options) {
        return this.request("GET", `${appHostingPath(env)}/logs`, undefined, options);
    }
    resources(env, options) {
        return this.request("GET", `${appHostingPath(env)}/resources`, undefined, options);
    }
    /** Starts connecting GitHub; open installUrl in a browser. */
    connectGitHub(env, options) {
        return this.request("POST", `${appHostingPath(env)}/github/connect`, undefined, options);
    }
    /** Finishes a connection the same principal started, with what GitHub's redirect gave. */
    completeGitHub(env, input, options) {
        return this.request("POST", `${appHostingPath(env)}/github/callback`, input, options);
    }
    /** The environment's selected repository. */
    repository(env, options) {
        return this.request("GET", `${appHostingPath(env)}/github/repository`, undefined, options);
    }
    selectRepository(env, input, options) {
        return this.request("POST", `${appHostingPath(env)}/github/repository`, input, options);
    }
}
function appHostingCompanyPath(companySlug) {
    const company = companySlug.trim();
    if (!company)
        throw new Error("custd: app hosting needs a company slug");
    return `/app-hosting/companies/${encodeURIComponent(company)}/environments`;
}
function appHostingLimitPath(companySlug) {
    const company = companySlug.trim();
    if (!company)
        throw new Error("custd: app hosting needs a company slug");
    return `/app-hosting/companies/${encodeURIComponent(company)}/environment-limit`;
}
function appHostingDomainPath(env, domainId) {
    const id = domainId.trim();
    if (!id)
        throw new Error("custd: app hosting domain needs an id");
    return `${appHostingPath(env)}/domains/${encodeURIComponent(id)}`;
}
function appHostingPath(env) {
    const company = env.companySlug.trim();
    const environment = env.projectEnvironmentUuid.trim();
    if (!company || !environment) {
        throw new Error("custd: app hosting needs a company slug and a project environment UUID");
    }
    return `${appHostingCompanyPath(company)}/${encodeURIComponent(environment)}`;
}
