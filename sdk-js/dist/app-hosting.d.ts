import type { RequestOptions } from "./index.js";
type AppHostingRequester = <T>(method: string, path: string, body?: unknown, options?: RequestOptions) => Promise<T>;
/** One company's project environment, which hosts the server-side app. */
export type AppHostingEnvironment = {
    companySlug: string;
    projectEnvironmentUuid: string;
};
/** CPU and memory requests and limits. A zero or omitted limit means none. */
export type AppHostingServerResources = {
    cpuRequestMillicores: number;
    cpuLimitMillicores?: number;
    memoryRequestMib: number;
    memoryLimitMib?: number;
};
/** One public (non-secret) environment value. */
export type AppHostingEnvVar = {
    name: string;
    value: string;
};
/** One secret environment value, by name only. Its value is written with setSecret. */
export type AppHostingSecretEnv = {
    name: string;
};
/** One declared secret's value. It is written once and never returned. */
export type AppHostingSecretValue = {
    value: string;
};
/**
 * The app server, built from the selected repository. buildCommand builds the server in
 * sourceRoot; a compiled runtime's build must write the executable runCommand names. runCommand starts the server, run in
 * sourceRoot, the repository directory the build runs in (omitted for its root). systemPackages are
 * up to 16 unique operating system package names the build installs. secrets name values written
 * with setSecret; the server starts once every one has a value. DATABASE_URL, the S3_* names and
 * CUSTD_* names are reserved and may not appear in env or secrets.
 */
export type AppHostingServer = {
    repositorySelectionUuid: string;
    sourceRoot?: string;
    buildCommand?: string[];
    runCommand: string[];
    runtime: "dotnet" | "go" | "laravel" | "node" | "python" | "ruby" | "rust";
    runtimeVersion?: string;
    systemPackages?: string[];
    healthPath: string;
    env?: AppHostingEnvVar[];
    secrets?: AppHostingSecretEnv[];
    resources: AppHostingServerResources;
    port: number;
};
/** The app's PostgreSQL database. migrationCommand runs once per release, before it serves. */
export type AppHostingDatabase = {
    engine: "postgres";
    extensions?: string[];
    migrationCommand?: string[];
};
/** The environment's private bucket, sized in GiB. */
export type AppHostingBucket = {
    packageGib: number;
};
/** What the environment's server-side app needs. An omitted database or bucket is not provisioned. */
export type AppHostingDeclaration = {
    database?: AppHostingDatabase;
    bucket?: AppHostingBucket;
    server: AppHostingServer;
};
export type AppHostingDeclarationResponse = {
    declaration: AppHostingDeclaration;
    revision: number;
};
export type AppHostingState = "provisioning" | "applying" | "ready" | "failed" | "removing" | "removed";
/** The app's one state with its reason, and what is declared, applied and deployed. */
export type AppHostingStatus = {
    nextAttemptAt?: string;
    observedAt?: string;
    state: AppHostingState;
    reasonCode?: string;
    reasonDetail?: string;
    sourceCommitSha?: string;
    declaredRevision: number;
    appliedRevision: number;
    attempts: number;
    deployPending: boolean;
    removalRequested: boolean;
    running: boolean;
};
export type AppHostingLogEntry = {
    container: string;
    lines: string[];
};
/** Recent container output. readable is false, with a detail, when it cannot be read yet. */
export type AppHostingLogs = {
    detail?: string;
    entries: AppHostingLogEntry[];
    readable: boolean;
};
export type AppHostingDatabaseStatus = {
    retirementFailure?: string;
    name: string;
    engine: string;
    retirementStatus?: string;
    extensions: string[];
};
export type AppHostingBucketStatus = {
    usedBytes?: number;
    name: string;
    status: string;
    statusMessage?: string;
    capacityBytes: number;
    usageStale: boolean;
};
/** The environment's database and bucket, without credentials. */
export type AppHostingResourceStatus = {
    databases: AppHostingDatabaseStatus[];
    buckets: AppHostingBucketStatus[];
};
/** The Custd GitHub App install URL to open in a browser, and when it expires. */
export type AppHostingGitHubConnect = {
    expiresAt: string;
    installUrl: string;
};
/** What GitHub's redirect gave the callback page. */
export type AppHostingGitHubCallbackRequest = {
    state: string;
    code: string;
    installationId: number;
};
export type AppHostingGitHubRepository = {
    fullName: string;
    defaultBranch: string;
    id: number;
    private: boolean;
};
/** The verified installation and the repositories the company may select. */
export type AppHostingGitHubCallback = {
    accountLogin: string;
    repositories: AppHostingGitHubRepository[];
    installationId: number;
};
export type AppHostingGitHubRepositoryRequest = {
    installationId: number;
    repositoryId: number;
};
/** The environment's selected repository; a declaration names it by repositorySelectionUuid. */
export type AppHostingGitHubRepositorySelection = {
    repositorySelectionUuid: string;
    repositoryFullName: string;
    status: "active" | "suspended" | "removed";
    installationId: number;
    repositoryId: number;
};
/** The environment's repository: connected is false, with no repository, until one is selected. */
export type AppHostingSelectedRepository = {
    repository?: AppHostingGitHubRepositorySelection;
    connected: boolean;
};
/** One project environment's app at a glance. */
export type AppHostingEnvironmentSummary = {
    observedAt?: string;
    projectEnvironmentUuid: string;
    state: AppHostingState;
    reasonCode?: string;
    declaredRevision: number;
    appliedRevision: number;
    deployPending: boolean;
    removalRequested: boolean;
    running: boolean;
};
/** The company's server-side apps, ordered by project environment UUID. */
export type AppHostingEnvironmentList = {
    environments: AppHostingEnvironmentSummary[];
};
export type AppHostingGitHubShownRepository = {
    fullName: string;
    id: number;
};
export type AppHostingGitHubInstallation = {
    status: "active" | "suspended" | "removed";
    accountLogin: string;
    repositories: AppHostingGitHubShownRepository[];
    installationId: number;
};
/** Whether the Custd GitHub App is configured, and each installation with the repositories its installer was shown. */
export type AppHostingGitHubConnection = {
    installations: AppHostingGitHubInstallation[];
    configured: boolean;
};
/** A project environment's server-side app: declaration, deploys, removal, read-back and GitHub. */
export declare class AppHostingClient {
    private readonly request;
    constructor(request: AppHostingRequester);
    declare(env: AppHostingEnvironment, declaration: AppHostingDeclaration, options?: RequestOptions): Promise<AppHostingDeclarationResponse>;
    /** The company's server-side apps. */
    list(companySlug: string, options?: RequestOptions): Promise<AppHostingEnvironmentList>;
    /** The company's GitHub connection, so a client without a browser callback can select a repository. */
    gitHub(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingGitHubConnection>;
    /** The latest declared revision. */
    declaration(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingDeclarationResponse>;
    /**
     * Writes the value of a secret the latest declaration names. The value goes to the app's secret
     * store and no call returns it. Accepted once the app's status is secrets_required or it runs its
     * latest declaration.
     */
    setSecret(env: AppHostingEnvironment, name: string, value: string, options?: RequestOptions): Promise<void>;
    /**
     * Issues the app's server a new Custd credential and writes it into the server's reserved CUSTD_*
     * secrets; it is never returned. Calling it again rotates the credential. A machine credential
     * names the platform user it acts for with options.owningUserUuid.
     */
    giveServerCredential(env: AppHostingEnvironment, options?: RequestOptions): Promise<void>;
    /** Schedules a build of the selected repository's default branch. */
    deploy(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingStatus>;
    /** Schedules removal of the app server, database and bucket. */
    remove(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingStatus>;
    status(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingStatus>;
    logs(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingLogs>;
    resources(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingResourceStatus>;
    /** Starts connecting GitHub; open installUrl in a browser. */
    connectGitHub(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingGitHubConnect>;
    /** Finishes a connection the same principal started, with what GitHub's redirect gave. */
    completeGitHub(env: AppHostingEnvironment, input: AppHostingGitHubCallbackRequest, options?: RequestOptions): Promise<AppHostingGitHubCallback>;
    /** The environment's selected repository. */
    repository(env: AppHostingEnvironment, options?: RequestOptions): Promise<AppHostingSelectedRepository>;
    selectRepository(env: AppHostingEnvironment, input: AppHostingGitHubRepositoryRequest, options?: RequestOptions): Promise<AppHostingGitHubRepositorySelection>;
}
export {};
