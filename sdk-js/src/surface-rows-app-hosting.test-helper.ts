import type { RowArea } from "./surface-conformance.test-helper.js";

const root = "/api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}";
const params = { companySlug: "acme", projectEnvironmentUuid: "env-1" };
const env = { companySlug: "acme", projectEnvironmentUuid: "env-1" };

export const appHostingRows: RowArea = {
  rows: [
    {
      id: `app-delivery PUT ${root}/declaration`,
      params,
      call: (c) =>
        c.custd.appHosting.declare(env, {
          server: {
            repositorySelectionUuid: "sel-1",
            runtime: "node",
            runCommand: ["node", "server.js"],
            healthPath: "/health",
            resources: { cpuRequestMillicores: 100, memoryRequestMib: 128 },
            port: 8080,
          },
        }),
    },
    {
      id: "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments",
      params: { companySlug: "acme" },
      call: (c) => c.custd.appHosting.list("acme"),
    },
    { id: `app-delivery GET ${root}/github`, params, call: (c) => c.custd.appHosting.gitHub(env) },
    {
      id: `app-delivery PUT ${root}/secrets/{name}`,
      params: { ...params, name: "API_KEY" },
      call: (c) => c.custd.appHosting.setSecret(env, "API_KEY", "value"),
    },
    {
      id: `app-delivery POST ${root}/server-credential`,
      params,
      call: (c) => c.custd.appHosting.giveServerCredential(env),
    },
    { id: `app-delivery GET ${root}/declaration`, params, call: (c) => c.custd.appHosting.declaration(env) },
    { id: `app-delivery GET ${root}/github/repository`, params, call: (c) => c.custd.appHosting.repository(env) },
    { id: `app-delivery POST ${root}/deploys`, params, call: (c) => c.custd.appHosting.deploy(env) },
    { id: `app-delivery DELETE ${root}`, params, call: (c) => c.custd.appHosting.remove(env) },
    { id: `app-delivery GET ${root}/status`, params, call: (c) => c.custd.appHosting.status(env) },
    { id: `app-delivery GET ${root}/logs`, params, call: (c) => c.custd.appHosting.logs(env) },
    { id: `app-delivery GET ${root}/resources`, params, call: (c) => c.custd.appHosting.resources(env) },
    { id: `app-delivery POST ${root}/github/connect`, params, call: (c) => c.custd.appHosting.connectGitHub(env) },
    {
      id: `app-delivery POST ${root}/github/callback`,
      params,
      call: (c) => c.custd.appHosting.completeGitHub(env, { state: "s", code: "c", installationId: 7 }),
    },
    {
      id: `app-delivery POST ${root}/github/repository`,
      params,
      call: (c) => c.custd.appHosting.selectRepository(env, { installationId: 7, repositoryId: 9 }),
    },
  ],
  decoded: [],
};
