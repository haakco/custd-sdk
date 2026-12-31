import { AppHostingCalls, type AppHostingEnvironment, type AppHostingSiteCopyImport } from "./app-hosting-calls.js";
import { type RequestOptions } from "./request.js";
export * from "./app-hosting-calls.js";
/** Hosting for an app: its declaration, deployments, domains, storage, databases and temporary site copies. */
export declare class AppHostingClient extends AppHostingCalls {
    /** Upload one backup file for an open temporary site copy import. */
    uploadSiteCopyImportFile(env: AppHostingEnvironment, siteCopyUuid: string, importUuid: string, file: Blob, filename?: string, options?: RequestOptions): Promise<AppHostingSiteCopyImport>;
}
