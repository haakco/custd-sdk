/**
 * What a company's machine credentials (OAuth clients) may do, per feature area, for the whole
 * company and for each machine. The policy only narrows: an allowed area still needs the client's
 * own scopes, and a blocked area refuses that company's machines with a problem coded
 * `machine_access_blocked` whose `machineAccess` member names the setting.
 */

export const MACHINE_ACCESS_AREAS = {
  sites: "sites",
  reporting: "reporting",
  privacyErasure: "privacy_erasure",
  destructiveJobs: "destructive_jobs",
  usersAccess: "users_access",
  provisioning: "provisioning_credentials",
  ingestSchemas: "ingest_schemas",
  usageBilling: "usage_billing",
} as const;

export type MachineAccessArea = (typeof MACHINE_ACCESS_AREAS)[keyof typeof MACHINE_ACCESS_AREAS];

/** A company setting is allowed or blocked; a machine override may also inherit the company's. */
export const MACHINE_ACCESS_STATES = { allowed: "allowed", blocked: "blocked", inherit: "inherit" } as const;

export type MachineAccessState = (typeof MACHINE_ACCESS_STATES)[keyof typeof MACHINE_ACCESS_STATES];

/** The setting that decided an area, or that refused a request. */
export const MACHINE_ACCESS_DECIDED_BY = {
  company: "company",
  machine: "machine",
  /** The effective view found no matching OAuth scope for the area. */
  scope: "scope",
  /** The target company's "Allow Custd support automation" setting, for Custd's platform operator machine. */
  supportAutomation: "support_automation",
} as const;

export type MachineAccessDecidedBy = (typeof MACHINE_ACCESS_DECIDED_BY)[keyof typeof MACHINE_ACCESS_DECIDED_BY];

/** Problem codes of a machine access refusal; `unavailable` is a bounded retry, not a setting to change. */
export const MACHINE_ACCESS_PROBLEM_CODES = {
  blocked: "machine_access_blocked",
  unavailable: "machine_access_unavailable",
} as const;

/** The `machineAccess` member of a `machine_access_blocked` problem. */
export type MachineAccessBlock = {
  area: MachineAccessArea;
  blockedBy: MachineAccessDecidedBy;
  companySlug: string;
  clientId: string;
};
