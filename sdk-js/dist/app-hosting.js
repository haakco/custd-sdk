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
    /** A log-history window longer than six hours. */
    logHistoryRangeTooLong: "log_history_range_too_long",
    /** A log-history window older than 30 days. */
    logHistoryTooOld: "log_history_too_old",
    /** Malformed start, end or limit parameters on a log-history request. */
    invalidLogHistoryRange: "invalid_log_history_range",
    /** A database restore without confirm: true. */
    databaseRestoreNotConfirmed: "database_restore_not_confirmed",
    /** Hosting's refusal of a database restore, in its words. */
    databaseRestoreRefused: "database_restore_refused",
    /** A read of a database restore the app does not have. */
    databaseRestoreNotFound: "database_restore_not_found",
    /** The app's environment has not been created yet. */
    notProvisioned: "not_provisioned",
    /** A malformed scheduled job key. */
    invalidScheduleKey: "invalid_schedule_key",
    /** A malformed scheduled job run name. */
    invalidScheduleRun: "invalid_schedule_run",
    /** An active conflicting run prevents queuing an immediate schedule run. */
    hostingConflict: "hosting_conflict",
    /** Org-database endpoints require database.perOrganisation = true in the declaration. */
    notPerOrganisationDatabase: "not_per_organisation_database",
    /** The organisation database is not yet provisioned for that operation. */
    orgDatabaseNotReady: "org_database_not_ready",
    /** A destructive org-database operation requires confirm: true. */
    confirmRequired: "confirm_required",
    /** The project environment has no declared bucket. */
    bucketNotDeclared: "bucket_not_declared",
    /** A bucket object restore without confirm: true. */
    bucketRestoreNotConfirmed: "bucket_restore_not_confirmed",
    /** A bucket object restore missing key or versionId. */
    invalidBucketRestoreRequest: "invalid_bucket_restore_request",
    /** The named object or version was not found in the bucket. */
    bucketObjectNotFound: "bucket_object_not_found",
    /** Malformed prefix, marker or limit parameters on a bucket version listing. */
    invalidBucketVersionQuery: "invalid_bucket_version_query",
    /** Hosting's refusal of a bucket object operation, in its words. */
    bucketOperationRefused: "bucket_operation_refused",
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
    /**
     * Asks for an export of the app's live database, as the owner does before removal. Name a backup
     * source's id to export that backup instead.
     */
    requestDatabaseExport(env, options, sourceId) {
        return this.request("POST", `${appHostingPath(env)}/database-exports`, sourceId ? { sourceId } : undefined, options);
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
    /** Lists the database's native backup captures that may be prepared as restorable exports. */
    listAppHostingDatabaseBackupSources(env, options) {
        return this.request("GET", `${appHostingPath(env)}/database-backup-sources`, undefined, options);
    }
    /** Asks Hosting to discover the database's backup captures again. */
    refreshAppHostingDatabaseBackupSources(env, options) {
        return this.request("POST", `${appHostingPath(env)}/database-backup-sources/refresh`, undefined, options);
    }
    /** The app's own domains. */
    domains(env, options) {
        return this.request("GET", `${appHostingPath(env)}/domains`, undefined, options);
    }
    /**
     * Adds a domain. A name a proven company domain covers goes straight on to its routing records; otherwise it
     * returns the company domain's TXT record, which proves every name under it.
     */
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
    /** Retained container log lines for one window. */
    getAppHostingLogHistory(env, query = {}, options) {
        const params = new URLSearchParams();
        if (query.start !== undefined && query.start.trim() !== "")
            params.set("start", query.start.trim());
        if (query.end !== undefined && query.end.trim() !== "")
            params.set("end", query.end.trim());
        if (query.limit !== undefined && query.limit > 0)
            params.set("limit", String(query.limit));
        const encoded = params.toString();
        const suffix = encoded ? `/log-history?${encoded}` : "/log-history";
        return this.request("GET", `${appHostingPath(env)}${suffix}`, undefined, options);
    }
    /** Overwrites the app's live database from one finished export; confirm must be true. */
    requestAppHostingDatabaseRestore(env, input, options) {
        const exportId = input.exportId.trim();
        if (!exportId)
            throw new Error("custd: app hosting database restore needs an export id");
        return this.request("POST", `${appHostingPath(env)}/database-restores`, { exportId, confirm: input.confirm }, options);
    }
    /** Reads one database restore operation's status and phase. */
    getAppHostingDatabaseRestore(env, restoreId, options) {
        const id = restoreId.trim();
        if (!id)
            throw new Error("custd: app hosting database restore needs a restore id");
        return this.request("GET", `${appHostingPath(env)}/database-restores/${encodeURIComponent(id)}`, undefined, options);
    }
    /** Lists each declared scheduled job's current state and recent runs. */
    listAppHostingSchedules(env, options) {
        return this.request("GET", `${appHostingPath(env)}/schedules`, undefined, options);
    }
    /** Reads one scheduled job run's container output on demand. */
    getAppHostingScheduleRunLog(env, runName, options) {
        const name = runName.trim();
        if (!name)
            throw new Error("custd: app hosting schedule run log needs a run name");
        return this.request("GET", `${appHostingPath(env)}/schedules/runs/${encodeURIComponent(name)}/log`, undefined, options);
    }
    /** Pauses future scheduled runs of one declared job. */
    pauseAppHostingSchedule(env, key, options) {
        return this.request("POST", `${appHostingSchedulePath(env, key)}/pause`, undefined, options);
    }
    /** Resumes future scheduled runs of one paused declared job. */
    resumeAppHostingSchedule(env, key, options) {
        return this.request("POST", `${appHostingSchedulePath(env, key)}/resume`, undefined, options);
    }
    /** Queues an immediate run of one declared job. */
    runAppHostingScheduleNow(env, key, options) {
        return this.request("POST", `${appHostingSchedulePath(env, key)}/run`, undefined, options);
    }
    /** Lists every per-organisation PostgreSQL database in the project environment. */
    listAppHostingOrgDatabases(env, options) {
        return this.request("GET", `${appHostingPath(env)}/org-databases`, undefined, options);
    }
    /** Provisions and migrates one organisation's dedicated PostgreSQL database. */
    ensureAppHostingOrgDatabase(env, organisationUuid, options) {
        const org = requireOrgDatabaseUuid(organisationUuid);
        return this.request("POST", `${appHostingPath(env)}/org-databases`, { organisationUuid: org }, options);
    }
    /** Returns one organisation database with live traffic readiness. */
    getAppHostingOrgDatabase(env, organisationUuid, options) {
        const org = requireOrgDatabaseUuid(organisationUuid);
        return this.request("GET", `${appHostingPath(env)}/org-databases/${encodeURIComponent(org)}`, undefined, options);
    }
    /** Runs database migrations across active organisation databases. */
    startAppHostingOrgDatabaseFleetMigration(env, releaseVersion, options) {
        const rel = releaseVersion?.trim();
        return this.request("POST", `${appHostingPath(env)}/org-databases/migrate`, rel ? { releaseVersion: rel } : {}, options);
    }
    /** Reads a tracked fleet migration and its target statuses. */
    getAppHostingOrgDatabaseFleetMigration(env, migrationUuid, options) {
        const mig = requireOrgMigrationUuid(migrationUuid);
        return this.request("GET", `${appHostingPath(env)}/org-databases/migrations/${encodeURIComponent(mig)}`, undefined, options);
    }
    /** Retries only failed or incomplete targets in a fleet migration. */
    retryAppHostingOrgDatabaseFleetMigration(env, migrationUuid, options) {
        const mig = requireOrgMigrationUuid(migrationUuid);
        return this.request("POST", `${appHostingPath(env)}/org-databases/migrations/${encodeURIComponent(mig)}/retry`, undefined, options);
    }
    /** Triggers a scoped PITR restore of a single organisation database. */
    restoreAppHostingOrgDatabase(env, organisationUuid, request, options) {
        const org = requireOrgDatabaseUuid(organisationUuid);
        return this.request("POST", `${appHostingPath(env)}/org-databases/${encodeURIComponent(org)}/restore`, request, options);
    }
    /** Schedules one organisation database for Hosting retirement after retention. */
    retireAppHostingOrgDatabase(env, organisationUuid, request, options) {
        const org = requireOrgDatabaseUuid(organisationUuid);
        return this.request("POST", `${appHostingPath(env)}/org-databases/${encodeURIComponent(org)}/retire`, request, options);
    }
    /** Lists object versions in the project environment's private bucket. */
    listAppHostingBucketVersions(env, query = {}, options) {
        if (query.limit !== undefined && query.limit < 0) {
            throw new Error("custd: app hosting bucket version limit must be positive");
        }
        const params = new URLSearchParams();
        if (query.prefix !== undefined && query.prefix !== "")
            params.set("prefix", query.prefix);
        if (query.keyMarker !== undefined && query.keyMarker !== "")
            params.set("keyMarker", query.keyMarker);
        if (query.versionIdMarker !== undefined && query.versionIdMarker !== "") {
            params.set("versionIdMarker", query.versionIdMarker);
        }
        if (query.limit !== undefined && query.limit > 0)
            params.set("limit", String(query.limit));
        const encoded = params.toString();
        const suffix = encoded ? `/bucket/versions?${encoded}` : "/bucket/versions";
        return this.request("GET", `${appHostingPath(env)}${suffix}`, undefined, options);
    }
    /** Restores a prior version of a bucket object as the current object; confirm must be true. */
    restoreAppHostingBucketObject(env, input, options) {
        const key = input.key.trim();
        if (!key)
            throw new Error("custd: app hosting bucket object restore needs a key");
        const versionId = input.versionId.trim();
        if (!versionId)
            throw new Error("custd: app hosting bucket object restore needs a version id");
        return this.request("POST", `${appHostingPath(env)}/bucket/restore`, { key, versionId, confirm: input.confirm }, options);
    }
}
function requireOrgDatabaseUuid(value) {
    const trimmed = value.trim();
    if (!trimmed)
        throw new Error("custd: org database needs an organisation uuid");
    return trimmed;
}
function requireOrgMigrationUuid(value) {
    const trimmed = value.trim();
    if (!trimmed)
        throw new Error("custd: org database fleet migration needs a migration uuid");
    return trimmed;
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
function appHostingSchedulePath(env, key) {
    const trimmed = key.trim();
    if (!trimmed)
        throw new Error("custd: app hosting schedule needs a key");
    return `${appHostingPath(env)}/schedules/${encodeURIComponent(trimmed)}`;
}
function appHostingPath(env) {
    const company = env.companySlug.trim();
    const environment = env.projectEnvironmentUuid.trim();
    if (!company || !environment) {
        throw new Error("custd: app hosting needs a company slug and a project environment UUID");
    }
    return `${appHostingCompanyPath(company)}/${encodeURIComponent(environment)}`;
}
