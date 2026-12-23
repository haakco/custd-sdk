// Types for an auth-project environment's authentication domain, its realm brand logo and its
// app item links. The operations live on `admin.authProjects`.

/** The realm workload an incident image override pins. */
export const AUTH_PROJECT_DOMAIN_IMAGE_COMPONENTS = {
  gateway: "gateway",
  hydra: "hydra",
} as const;

export type AuthProjectDomainImageComponent =
  (typeof AUTH_PROJECT_DOMAIN_IMAGE_COMPONENTS)[keyof typeof AUTH_PROJECT_DOMAIN_IMAGE_COMPONENTS];
