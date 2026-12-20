from __future__ import annotations

import json
import pathlib
import sys
import unittest
from typing import Any

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd import CustdClient, PutProjectSecretRequest

FIXTURE = json.loads(
    (pathlib.Path(__file__).resolve().parents[2] / "contract-fixtures" / "project-secrets.json").read_text(
        encoding="utf-8"
    )
)


class ProjectSecretsTests(unittest.TestCase):
    def test_all_routes_and_request_redaction(self) -> None:
        recorded: list[tuple[str, str, Any]] = []
        responses: list[tuple[int, dict[str, Any]]] = [
            (201, FIXTURE["secretMetadata"]),
            (200, FIXTURE["listSecretsResponse"]),
            (201, FIXTURE["bindingMetadata"]),
            (200, FIXTURE["revokeBindingResponse"]),
            (200, FIXTURE["deleteSecretResponse"]),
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
        req = PutProjectSecretRequest(
            purpose=FIXTURE["putSecretRequest"]["purpose"],
            value=FIXTURE["putSecretRequest"]["value"],
            companyId=FIXTURE["putSecretRequest"]["companyId"],
        )
        self.assertNotIn("sk-example-never-returned", repr(req))
        self.assertIn("[REDACTED]", repr(req))

        created = client.project_secrets.put_project_secret(
            "proj-1", "env-1", "openai-vision", req, company_id="comp-1"
        )
        self.assertEqual(created["name"], "openai-vision")

        listed = client.project_secrets.list_project_secrets("proj-1", "env-1", company_id="comp-1")
        self.assertEqual(listed["secrets"], [])

        binding = client.project_secrets.create_project_secret_binding(
            "proj-1", "env-1", "sec-1", FIXTURE["createBindingRequest"], company_id="comp-1"
        )
        self.assertEqual(binding["scopeRef"], "processing_vision_openai")

        revoked = client.project_secrets.revoke_project_secret_binding(
            "proj-1", "env-1", "sec-1", "bind-1", company_id="comp-1"
        )
        self.assertTrue(revoked["revoked"])

        deleted = client.project_secrets.delete_project_secret("proj-1", "env-1", "sec-1", company_id="comp-1")
        self.assertTrue(deleted["deleted"])

        self.assertEqual(
            [(m, u) for m, u, _ in recorded],
            [
                (
                    "PUT",
                    "https://custd.example/api/v1/project-secrets/projects/proj-1/environments/env-1/secrets/openai-vision?companyId=comp-1",
                ),
                (
                    "GET",
                    "https://custd.example/api/v1/project-secrets/projects/proj-1/environments/env-1/secrets?companyId=comp-1",
                ),
                (
                    "POST",
                    "https://custd.example/api/v1/project-secrets/projects/proj-1/environments/env-1/secrets/sec-1/bindings?companyId=comp-1",
                ),
                (
                    "DELETE",
                    "https://custd.example/api/v1/project-secrets/projects/proj-1/environments/env-1/secrets/sec-1/bindings/bind-1?companyId=comp-1",
                ),
                (
                    "DELETE",
                    "https://custd.example/api/v1/project-secrets/projects/proj-1/environments/env-1/secrets/sec-1?companyId=comp-1",
                ),
            ],
        )


if __name__ == "__main__":
    unittest.main()
