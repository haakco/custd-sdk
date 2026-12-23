import type { RowArea } from "./surface-conformance.test-helper.js";

const root = "/api/v1/admin/auth-projects/{projectId}/environments/{environmentId}";
const params = { projectId: "project-1", environmentId: "environment-1" };
const release = { ...params, releaseId: "release-1" };

export const authProjectRows: RowArea = {
  rows: [
    {
      id: `admin-api GET ${root}/permissions`,
      params,
      call: (c) => c.custd.admin.authProjects.listAuthProjectPermissions("project-1", "environment-1"),
    },
    {
      id: `admin-api PUT ${root}/permissions/{permissionSlug}`,
      params: { ...params, permissionSlug: "cases.read" },
      call: (c) =>
        c.custd.admin.authProjects.upsertAuthProjectPermission("project-1", "environment-1", "cases.read", {
          name: "Read cases",
          permissionGroup: "Cases",
          description: "",
        }),
    },
    {
      id: `admin-api DELETE ${root}/permissions/{permissionSlug}`,
      params: { ...params, permissionSlug: "cases.read" },
      call: (c) => c.custd.admin.authProjects.deleteAuthProjectPermission("project-1", "environment-1", "cases.read"),
    },
    {
      id: `admin-api GET ${root}/roles`,
      params,
      query: { organisationId: "organisation-1" },
      call: (c) => c.custd.admin.authProjects.listAuthProjectRoles("project-1", "environment-1", "organisation-1"),
    },
    {
      id: `admin-api POST ${root}/roles`,
      params,
      call: (c) =>
        c.custd.admin.authProjects.createAuthProjectRole("project-1", "environment-1", {
          slug: "reviewer",
          name: "Reviewer",
          permissions: ["cases.read"],
        }),
    },
    {
      id: `admin-api PUT ${root}/roles/{roleId}`,
      params: { ...params, roleId: "role-1" },
      call: (c) =>
        c.custd.admin.authProjects.updateAuthProjectRole("project-1", "environment-1", "role-1", {
          name: "Reviewer",
          permissions: ["cases.read"],
        }),
    },
    {
      id: `admin-api DELETE ${root}/roles/{roleId}`,
      params: { ...params, roleId: "role-1" },
      call: (c) => c.custd.admin.authProjects.deleteAuthProjectRole("project-1", "environment-1", "role-1"),
    },
    {
      id: `admin-api PUT ${root}/memberships/{membershipId}/roles`,
      params: { ...params, membershipId: "membership-1" },
      call: (c) =>
        c.custd.admin.authProjects.setAuthProjectMembershipRoles("project-1", "environment-1", "membership-1", {
          roles: ["reviewer"],
        }),
    },
    {
      id: `admin-api GET ${root}/client-releases`,
      params,
      query: { limit: "3" },
      call: (c) => c.custd.admin.authProjects.listClientReleases("project-1", "environment-1", 3),
    },
    {
      id: `admin-api POST ${root}/client-releases`,
      params,
      call: (c) =>
        c.custd.admin.authProjects.createClientRelease("project-1", "environment-1", { version: "1.2.0", files: [] }),
    },
    {
      id: `admin-api POST ${root}/client-releases/{releaseId}/files/{os}/{arch}/{name}`,
      params: { ...release, os: "darwin", arch: "arm64", name: "app.bin" },
      call: (c) =>
        c.custd.admin.authProjects.uploadClientReleaseFile(
          "project-1",
          "environment-1",
          "release-1",
          "darwin",
          "arm64",
          "app.bin",
          new Uint8Array([1]),
        ),
    },
    {
      id: `admin-api POST ${root}/client-releases/{releaseId}/verify`,
      params: release,
      call: (c) => c.custd.admin.authProjects.verifyClientRelease("project-1", "environment-1", "release-1"),
    },
    {
      id: `admin-api POST ${root}/client-releases/{releaseId}/withdraw`,
      params: release,
      call: (c) => c.custd.admin.authProjects.withdrawClientRelease("project-1", "environment-1", "release-1"),
    },
  ],
  decoded: [],
};
