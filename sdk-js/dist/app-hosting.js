import { AppHostingCalls } from "./app-hosting-calls.js";
import { apiPath, fillLists } from "./request.js";
export * from "./app-hosting-calls.js";
/** Hosting for an app: its declaration, deployments, domains, storage, databases and temporary site copies. */
export class AppHostingClient extends AppHostingCalls {
    /** Upload one backup file for an open temporary site copy import. */
    async uploadSiteCopyImportFile(env, siteCopyUuid, importUuid, file, filename = "file", options) {
        const form = new FormData();
        form.append("file", file, filename);
        const path = apiPath("/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/site-copies/{siteCopyUuid}/imports/{importUuid}/files", {
            companySlug: env.companySlug,
            projectEnvironmentUuid: env.projectEnvironmentUuid,
            siteCopyUuid,
            importUuid,
        });
        return fillLists(await this.request("POST", path, form, options), [
            "awaitingFiles",
            "detected.completePrefixes",
            "omissions",
        ]);
    }
}
