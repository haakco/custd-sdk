from __future__ import annotations

import json
import pathlib
import sys
import unittest
from typing import Any

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd import CustdClient, parse_principal_import_csv

FIXTURE = json.loads(
    (pathlib.Path(__file__).resolve().parents[2] / "contract-fixtures" / "auth-takeover.json").read_text(
        encoding="utf-8"
    )
)


class AuthTakeoverTests(unittest.TestCase):
    def test_auth_takeover_routes_and_csv_helper(self) -> None:
        recorded: list[tuple[str, str, Any]] = []
        org_response = {
            "organisationId": "org-1",
            "slug": "acme",
            "name": "Acme",
            "identityPoolId": "pool-1",
            "mfaRequired": True,
        }
        responses: list[tuple[int, dict[str, Any]]] = [
            (200, FIXTURE["importResponse"]),
            (200, FIXTURE["importResponse"]),
            (200, org_response),
            (200, FIXTURE["accountWebhook"]),
            (200, FIXTURE["accountWebhook"]),
        ]

        def transport(
            method: str,
            url: str,
            body: Any,
            headers: dict[str, str],
            timeout: float,
        ) -> dict[str, Any]:
            del headers, timeout
            recorded.append((method, url, body))
            status, payload = responses.pop(0)
            return {"status": status, "body": json.dumps(payload)}

        client = CustdClient(base_url="https://custd.example", token="tok", admin_transport=transport)
        proj = "proj-1"
        env = "env-1"

        res = client.admin.auth_projects.import_application_principals(proj, env, FIXTURE["importRequest"])
        self.assertEqual(res["created"], 1)

        csv_text = (
            "\ufeffemail,first_name,last_name,role,roles,organisation_slug\n"
            'alice@example.com,Alice,Clinician,member,"member,viewer",acme\n'
        )
        csv_res = client.admin.auth_projects.import_application_principals_csv(proj, env, csv_text)
        self.assertEqual(csv_res["total"], 1)
        self.assertEqual(
            recorded[1][2],
            {
                "rows": [
                    {
                        "email": "alice@example.com",
                        "firstName": "Alice",
                        "lastName": "Clinician",
                        "role": "member",
                        "roles": ["member", "viewer"],
                        "organisationSlug": "acme",
                    }
                ]
            },
        )

        updated_org = client.admin.auth_projects.update_auth_project_organisation(
            proj, env, "org-1", FIXTURE["updateOrganisationRequest"]
        )
        self.assertTrue(updated_org["mfaRequired"])

        hook = client.admin.auth_projects.get_auth_project_account_webhook(proj, env)
        self.assertTrue(hook["enabled"])

        upserted = client.admin.auth_projects.upsert_auth_project_account_webhook(
            proj, env, FIXTURE["accountWebhookUpsertRequest"]
        )
        self.assertEqual(upserted["endpointUrl"], FIXTURE["accountWebhook"]["endpointUrl"])

        self.assertEqual(
            [(m, u) for m, u, _ in recorded],
            [
                ("POST", f"https://custd.example/api/v1/admin/auth-projects/{proj}/environments/{env}/principals/import"),
                ("POST", f"https://custd.example/api/v1/admin/auth-projects/{proj}/environments/{env}/principals/import"),
                ("PATCH", f"https://custd.example/api/v1/admin/auth-projects/{proj}/environments/{env}/organisations/org-1"),
                ("GET", f"https://custd.example/api/v1/admin/auth-projects/{proj}/environments/{env}/account-webhooks"),
                ("PUT", f"https://custd.example/api/v1/admin/auth-projects/{proj}/environments/{env}/account-webhooks"),
            ],
        )

    def test_parse_principal_import_csv_validation(self) -> None:
        with self.assertRaises(ValueError):
            parse_principal_import_csv("firstName,lastName\nAlice,Smith\n")
        with self.assertRaises(ValueError):
            parse_principal_import_csv("email,firstName\n,Alice\n")


if __name__ == "__main__":
    unittest.main()
