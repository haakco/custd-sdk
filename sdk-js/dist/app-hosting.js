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
    /** Schedules removal of the app server, database and bucket. */
    remove(env, options) {
        return this.request("DELETE", appHostingPath(env), undefined, options);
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
function appHostingPath(env) {
    const company = env.companySlug.trim();
    const environment = env.projectEnvironmentUuid.trim();
    if (!company || !environment) {
        throw new Error("custd: app hosting needs a company slug and a project environment UUID");
    }
    return `${appHostingCompanyPath(company)}/${encodeURIComponent(environment)}`;
}
