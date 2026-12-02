/** A project environment's server-side app: declaration, deploys, removal, read-back and GitHub. */
export class AppHostingClient {
    constructor(request) {
        this.request = request;
    }
    declare(env, declaration, options) {
        return this.request("PUT", `${appHostingPath(env)}/declaration`, declaration, options);
    }
    /** The latest declared revision. */
    declaration(env, options) {
        return this.request("GET", `${appHostingPath(env)}/declaration`, undefined, options);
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
function appHostingPath(env) {
    const company = env.companySlug.trim();
    const environment = env.projectEnvironmentUuid.trim();
    if (!company || !environment) {
        throw new Error("custd: app hosting needs a company slug and a project environment UUID");
    }
    return `/app-hosting/companies/${encodeURIComponent(company)}/environments/${encodeURIComponent(environment)}`;
}
