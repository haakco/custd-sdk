"""Deleting an environment, a project or a linked site, and the previews made before."""

import json
import pathlib
import sys
import unittest
from typing import Any

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd import (
    LINKED_SITE_CHANGED_CODE,
    LOGIN_ADDRESS_HELD_CODE,
    AuthProjectAdminClient,
    CustdClient,
    RequestError,
)

FIXTURE = pathlib.Path(__file__).resolve().parents[2] / "contract-fixtures" / "auth-project-deletion.json"
ANSWERS = json.loads(FIXTURE.read_text(encoding="utf-8"))
PROJECT = "http://localhost:8080/api/v1/admin/auth-projects/project-1"
ENVIRONMENT = f"{PROJECT}/environments/environment-1"
SHOP = "01957abc-0000-7000-8000-000000000002"
OWNER = "01957abc-0000-7000-8000-0000000000aa"


def client_answering(name: str, status: int = 200) -> tuple[AuthProjectAdminClient, list[tuple[str, str, Any, Any]]]:
    calls: list[tuple[str, str, Any, Any]] = []

    def transport(method: str, url: str, payload: Any, headers: dict[str, str], timeout: float) -> dict[str, Any]:
        calls.append((method, url, payload, headers.get("X-Custd-Owning-User-UUID")))
        return {"status": status, "body": json.dumps(ANSWERS[name])}

    client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)
    return client.admin.auth_projects, calls


class AuthProjectDeletionTest(unittest.TestCase):
    def test_previews_name_sites_and_refusal(self) -> None:
        projects, calls = client_answering("environmentPreview")
        environment = projects.preview_environment_deletion("project-1", "environment-1", {"owning_user_uuid": OWNER})
        self.assertEqual([("GET", f"{ENVIRONMENT}/deletion-preview", None, OWNER)], calls)
        self.assertEqual(LOGIN_ADDRESS_HELD_CODE, environment["refusal"])
        self.assertTrue(environment["canDeleteLinkedSites"])
        self.assertEqual([7, 0], [site["errorIssues"] for site in environment["linkedSites"]])

        projects, calls = client_answering("projectPreview")
        project = projects.preview_project_deletion("project-1", {"owning_user_uuid": OWNER})
        self.assertEqual([("GET", f"{PROJECT}/deletion-preview", None, OWNER)], calls)
        self.assertNotIn("refusal", project)
        self.assertEqual(1, project["released"]["environments"])

    def test_deletes_name_linked_sites(self) -> None:
        projects, calls = client_answering("environmentReceipt")
        environment = projects.delete_environment(
            "project-1", "environment-1", {"confirmSlug": "staging", "deleteLinkedSiteUuids": [SHOP]}
        )
        self.assertEqual({"confirmSlug": "staging", "deleteLinkedSiteUuids": [SHOP]}, calls[0][2])
        self.assertEqual(SHOP, environment["deletedLinkedSites"][0]["siteUuid"])
        self.assertEqual("Acme blog", environment["activeSites"][0]["name"])

        projects, calls = client_answering("projectReceipt")
        project = projects.delete_project("project-1", {"confirmSlug": "acme"})
        self.assertEqual({"confirmSlug": "acme"}, calls[0][2])
        self.assertEqual((1, 1), (len(project["deletedLinkedSites"]), len(project["activeSites"])))

    def test_deletes_one_linked_site(self) -> None:
        projects, calls = client_answering("deletedSite")
        site = projects.delete_environment_linked_site("project-1", "environment-1", SHOP, {"owning_user_uuid": OWNER})
        self.assertEqual([("DELETE", f"{ENVIRONMENT}/linked-sites/{SHOP}", None, OWNER)], calls)
        self.assertEqual(ANSWERS["deletedSite"], site)

        projects, _ = client_answering("linkedSiteChanged", 409)
        with self.assertRaises(RequestError) as refused:
            projects.delete_environment_linked_site("project-1", "environment-1", SHOP)
        self.assertEqual(LINKED_SITE_CHANGED_CODE, refused.exception.code)
