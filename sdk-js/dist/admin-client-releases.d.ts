/**
 * An environment's downloadable client releases: the
 * desktop and CLI builds a hosted app publishes for its users. A release is created from its
 * manifest, each listed file is uploaded as raw bytes, the release is verified once every file
 * reads back intact, and only the newest verified release is served as the app's latest.
 * Withdrawing stops offering a release; latest falls back to the newest good version. The
 * operations live on `admin.authProjects`.
 */
/** A pending release accepts uploads; a verified release is served; a withdrawn one never is. */
export type ClientReleaseState = "pending" | "verified" | "withdrawn";
/**
 * One downloadable artifact, addressed by operating system and architecture. `sha256` is the
 * lowercase hex digest of the bytes the upload must carry; bytes whose size or digest differ
 * from the manifest are refused.
 */
export type ClientReleaseFile = {
    os: string;
    arch: string;
    name: string;
    sha256: string;
    size: number;
};
/** The whole stored contract of one client release. `schema` versions the manifest shape. */
export type ClientReleaseManifest = {
    schema: number;
    releaseId: string;
    releaseVersion: string;
    createdAt: string;
    files: ClientReleaseFile[];
    minimumVersion?: string;
};
/** One client release in a list, without its file manifest. */
export type ClientReleaseSummary = {
    releaseId: string;
    version: string;
    state: ClientReleaseState;
    fileCount: number;
    totalBytes: number;
    createdAt: string;
    minimumVersion?: string;
    verifiedAt?: string;
    withdrawnAt?: string;
};
/** One stored client release with its manifest. */
export type ClientRelease = ClientReleaseSummary & {
    manifest: ClientReleaseManifest;
};
/** The environment's most recent client releases, newest first. */
export type ClientReleaseList = {
    releases: ClientReleaseSummary[];
};
/** A new client release: its version and files. The server assigns the identifier and time. */
export type CreateClientReleaseRequest = {
    version: string;
    files: ClientReleaseFile[];
    minimumVersion?: string;
};
/** The receipt for one stored client-release file. */
export type ClientReleaseUploadedFile = {
    os: string;
    arch: string;
    name: string;
    sha256: string;
    size: number;
};
