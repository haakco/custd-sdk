/**
 * An environment's downloadable client releases: the
 * desktop and CLI builds a hosted app publishes for its users. A release is created from its
 * manifest, each listed file is uploaded as raw bytes, the release is verified once every file
 * reads back intact, and only the newest verified release is served as the app's latest.
 * Withdrawing stops offering a release; latest falls back to the newest good version. The
 * operations live on `admin.authProjects`.
 */
export {};
