/** Problem codes about a sign-in domain. Branch on `CustdRequestError.code`, not on the detail text. */
export const AUTH_PROJECT_DOMAIN_PROBLEM_CODES = {
  /** The company holds as many login addresses as it may; `used` and `limit` on the problem hold the counts. Final until an address is released or the limit is raised. */
  limitReached: "auth_domain_limit_reached",
  /** A name, or the company's names together, was removed and set up again too often this week. `retryAt` on the problem says when it is possible again. */
  setUpTooOften: "auth_domain_set_up_too_often",
  /** An environment still has a login address, so it and its project cannot be deleted. Remove the address first. */
  loginAddressHeld: "login_address_held",
  /** An operator hold. Admission never clears it. */
  paused: "auth_domain_paused",
  /** The realm is being retired, so it accepts no further change. */
  retiring: "auth_domain_retiring",
  /** The address was removed. Bind or mint one to turn sign-in on again. */
  retired: "auth_domain_retired",
  /** The stored claim names a realm slot this deployment no longer installs; it is not moved. */
  slotUninstalled: "auth_domain_slot_uninstalled",
  /** The environment holds no address. */
  notBound: "auth_domain_not_bound",
  /** The address conflicts with another binding, or the stored claim disagrees with it. */
  conflict: "auth_domain_conflict",
  /** Reconciliation is already running; read the domain again once it finishes. */
  busy: "auth_domain_busy",
  /** No proven company domain covers the host; the problem names the one to prove first. */
  unverified: "auth_domain_unverified",
  /** This deployment cannot provision sign-in domains at all. */
  unavailable: "auth_domain_unavailable",
  /** The realm already holds an incident image override; clear it first. */
  imageOverrideActive: "auth_domain_image_override_active",
  /** The realm must serve a forward release before another image override. */
  imageOverrideSpent: "auth_domain_image_override_spent",
  /** The realm holds no image override to clear. */
  imageOverrideNotFound: "auth_domain_image_override_not_found",
  /** An override that does not name one component, one exact image and an expiry within 24 hours. */
  imageOverrideInvalid: "auth_domain_image_override_invalid",
} as const;

/** One of the problem codes about a sign-in domain. */
export type AuthProjectDomainProblemCode =
  (typeof AUTH_PROJECT_DOMAIN_PROBLEM_CODES)[keyof typeof AUTH_PROJECT_DOMAIN_PROBLEM_CODES];
