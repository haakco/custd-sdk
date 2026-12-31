import { AppHostingCalls, type AppHostingEnvironment, type AppHostingSiteCopyImport } from "./app-hosting-calls.js";
import { apiPath, fillLists, type RequestOptions } from "./request.js";

export * from "./app-hosting-calls.js";

/** Hosting for an app: its declaration, deployments, domains, storage, databases and temporary site copies. */
export class AppHostingClient extends AppHostingCalls {
  /** Upload one backup file for an open temporary site copy import. */
  async uploadSiteCopyImportFile(
    env: AppHostingEnvironment,
    siteCopyUuid: string,
    importUuid: string,
    file: Blob,
    filename = "file",
    options?: RequestOptions,
  ): Promise<AppHostingSiteCopyImport> {
    const form = new FormData();
    form.append("file", file, filename);
    const path = apiPath(
      "/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/site-copies/{siteCopyUuid}/imports/{importUuid}/files",
      {
        companySlug: env.companySlug,
        projectEnvironmentUuid: env.projectEnvironmentUuid,
        siteCopyUuid,
        importUuid,
      },
    );
    return fillLists(await this.request<AppHostingSiteCopyImport>("POST", path, form, options), [
      "awaitingFiles",
      "detected.completePrefixes",
      "omissions",
    ]);
  }
}
