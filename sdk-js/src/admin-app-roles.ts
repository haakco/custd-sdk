// Client-defined permissions and roles of one project environment, and the roles a membership
// holds. The operations live on `admin.authProjects`.

/** A permission the environment's application defines. */
export type EnvironmentPermission = {
  id: string;
  environmentId: string;
  slug: string;
  name: string;
  permissionGroup: string;
  description: string;
  createdAt: string;
};

export type EnvironmentPermissionList = {
  projectId: string;
  environmentId: string;
  permissions: EnvironmentPermission[];
};

export type EnvironmentPermissionUpsertRequest = { name: string; permissionGroup: string; description: string };

/** An environment-wide role, or one organisation's custom role when `organisationId` is set. */
export type EnvironmentRole = {
  id: string;
  environmentId: string;
  organisationId?: string;
  slug: string;
  name: string;
  isSystem: boolean;
  /** Permission slugs. */
  permissions: string[];
  createdAt: string;
};

export type EnvironmentRoleList = { projectId: string; environmentId: string; roles: EnvironmentRole[] };

/** Omit `organisationId` for an environment-wide role. */
export type EnvironmentRoleCreateRequest = {
  organisationId?: string;
  slug: string;
  name: string;
  permissions: string[];
};

/** Replaces the role's name and its whole permission set. */
export type EnvironmentRoleUpdateRequest = { name: string; permissions: string[] };

/** Replaces the whole set of role slugs a membership holds. */
export type MembershipRolesSetRequest = { roles: string[] };

export type MembershipRolesAssignment = {
  projectId: string;
  environmentId: string;
  membershipId: string;
  organisationId: string;
  primaryRole: string;
  roles: string[];
  permissions: string[];
};
