import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { AUTH_PROJECT_DELETION_PROBLEM_CODES, CustdClient, CustdRequestError } from "./index";

const answers = JSON.parse(
  readFileSync(new URL("../../contract-fixtures/auth-project-deletion.json", import.meta.url), "utf8"),
) as Record<string, unknown>;
const project = "http://localhost:8080/api/v1/admin/auth-projects/project-1";
const environment = `${project}/environments/environment-1`;
const shop = "01957abc-0000-7000-8000-000000000002";
const options = { owningUserUuid: "01957abc-0000-7000-8000-0000000000aa" };

function client(name: string, status = 200) {
  const fetchImpl = vi
    .fn()
    .mockResolvedValue(
      new Response(JSON.stringify(answers[name]), { status, headers: { "content-type": "application/json" } }),
    );
  const custd = new CustdClient({
    baseUrl: "http://localhost:8080",
    getToken: () => "admin-token",
    fetch: fetchImpl as unknown as typeof fetch,
  });
  const sent = () => {
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    return { url: String(url), method: init.method, body: init.body, headers: new Headers(init.headers) };
  };
  return { projects: custd.admin.authProjects, sent };
}

describe("deleting an environment, a project or a linked site", () => {
  it("previews both deletes with their sites and refusal", async () => {
    const first = client("environmentPreview");
    const preview = await first.projects.previewEnvironmentDeletion("project-1", "environment-1", options);
    expect(first.sent()).toMatchObject({ url: `${environment}/deletion-preview`, method: "GET" });
    expect(first.sent().headers.get("x-custd-owning-user-uuid")).toBe(options.owningUserUuid);
    expect(preview.refusal).toBe(AUTH_PROJECT_DELETION_PROBLEM_CODES.loginAddressHeld);
    expect(preview.canDeleteLinkedSites).toBe(true);
    expect(preview.linkedSites.map((site) => site.errorIssues)).toEqual([7, 0]);

    const second = client("projectPreview");
    const whole = await second.projects.previewProjectDeletion("project-1", options);
    expect(second.sent()).toMatchObject({ url: `${project}/deletion-preview`, method: "GET" });
    expect(second.sent().headers.get("x-custd-owning-user-uuid")).toBe(options.owningUserUuid);
    expect(whole.refusal).toBeUndefined();
    expect(whole.released.environments).toBe(1);
  });

  it("names linked sites in a delete and reads which stay active", async () => {
    const first = client("environmentReceipt");
    const body = { confirmSlug: "staging", deleteLinkedSiteUuids: [shop] };
    const receipt = await first.projects.deleteEnvironment("project-1", "environment-1", body, options);
    expect(JSON.parse(String(first.sent().body))).toEqual(body);
    expect(receipt.deletedLinkedSites[0]?.siteUuid).toBe(shop);
    expect(receipt.activeSites[0]?.name).toBe("Acme blog");

    const second = client("projectReceipt");
    const whole = await second.projects.deleteProject("project-1", { confirmSlug: "acme" }, options);
    expect(JSON.parse(String(second.sent().body))).toEqual({ confirmSlug: "acme" });
    expect([whole.deletedLinkedSites.length, whole.activeSites.length]).toEqual([1, 1]);
  });

  it("deletes one linked site and names the refusal", async () => {
    const { projects, sent } = client("deletedSite");
    const site = await projects.deleteEnvironmentLinkedSite("project-1", "environment-1", shop, options);
    expect(sent()).toMatchObject({ url: `${environment}/linked-sites/${shop}`, method: "DELETE" });
    expect(sent().headers.get("x-custd-owning-user-uuid")).toBe(options.owningUserUuid);
    expect(site).toEqual(answers.deletedSite);

    const refused = await client("linkedSiteChanged", 409)
      .projects.deleteEnvironmentLinkedSite("project-1", "environment-1", shop, options)
      .catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(CustdRequestError);
    expect((refused as CustdRequestError).code).toBe(AUTH_PROJECT_DELETION_PROBLEM_CODES.linkedSiteChanged);
  });
});
