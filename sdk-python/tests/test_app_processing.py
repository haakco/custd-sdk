from __future__ import annotations

import json
import pathlib
import sys
import unittest
from typing import Any

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd import (
    PROCESSING_MERGE_KEEP_USER_EDITS,
    PROCESSING_MERGE_MANUAL,
    PROCESSING_MERGE_PREFER_NEW_RESULT,
    CustdClient,
    three_way_merge,
)

FIXTURE = json.loads(
    (pathlib.Path(__file__).resolve().parents[2] / "contract-fixtures" / "app-processing.json").read_text(
        encoding="utf-8"
    )
)


class AppProcessingTests(unittest.TestCase):
    def test_app_processing_routes_follow_wire_contract(self) -> None:
        recorded: list[tuple[str, str, Any, dict[str, str]]] = []
        responses: list[tuple[int, dict[str, Any]]] = [
            (202, FIXTURE["jobQueued"]),
            (200, FIXTURE["jobList"]),
            (200, FIXTURE["jobQueued"]),
            (200, FIXTURE["status"]),
            (201, FIXTURE["jobMerged"]),
            (200, FIXTURE["config"]),
            (200, FIXTURE["config"]),
            (200, FIXTURE["usage"]),
        ]

        def transport(
            method: str,
            url: str,
            body: Any,
            headers: dict[str, str],
            timeout: float,
        ) -> dict[str, Any]:
            del timeout
            recorded.append((method, url, body, dict(headers)))
            status, payload = responses.pop(0)
            return {"status": status, "body": json.dumps(payload)}

        client = CustdClient(
            base_url="http://localhost:8080",
            token="app-server-token",
            admin_transport=transport,
        )
        org_id = FIXTURE["createJobRequest"]["organisationId"]

        created = client.admin.auth_projects.create_app_processing_job("env-1", FIXTURE["createJobRequest"])
        self.assertEqual(created["jobId"], "job-1")

        listed = client.admin.auth_projects.list_app_processing_jobs("env-1", org_id)
        self.assertEqual(len(listed["jobs"]), 1)

        fetched = client.admin.auth_projects.get_app_processing_job("env-1", "job-1", org_id)
        self.assertEqual(fetched["jobId"], "job-1")

        status = client.admin.auth_projects.get_app_processing_status("env-1")
        self.assertEqual(status["workerCount"], 2)

        merged = client.admin.auth_projects.merge_app_processing_candidates(
            "env-1", FIXTURE["mergeCandidatesRequest"]
        )
        self.assertEqual(merged["jobId"], "merged-1")
        self.assertEqual(merged["engineUsed"], "tesseract")
        self.assertEqual(merged["fallbackReason"], "vision_not_opted_in")
        self.assertEqual(merged["classificationStatus"], "not_opted_in")

        config = client.admin.auth_projects.get_app_processing_config("env-1")
        self.assertTrue(config["visionOptedIn"])

        updated_config = client.admin.auth_projects.update_app_processing_config(
            "env-1", FIXTURE["updateConfigRequest"]
        )
        self.assertEqual(updated_config["preferredModel"], "gpt-4o-mini")

        usage = client.admin.auth_projects.get_app_processing_usage(
            "env-1", month="2026-12", organisation_id=org_id
        )
        self.assertEqual(usage["visionJobsCount"], 3)

        self.assertEqual(
            [(m, u, b) for m, u, b, _ in recorded],
            [
                (
                    "POST",
                    "http://localhost:8080/api/v1/processing/environments/env-1/jobs",
                    FIXTURE["createJobRequest"],
                ),
                (
                    "GET",
                    f"http://localhost:8080/api/v1/processing/environments/env-1/jobs?organisationId={org_id}",
                    None,
                ),
                (
                    "GET",
                    f"http://localhost:8080/api/v1/processing/environments/env-1/jobs/job-1?organisationId={org_id}",
                    None,
                ),
                ("GET", "http://localhost:8080/api/v1/processing/environments/env-1/status", None),
                (
                    "POST",
                    "http://localhost:8080/api/v1/processing/environments/env-1/candidates/merge",
                    FIXTURE["mergeCandidatesRequest"],
                ),
                ("GET", "http://localhost:8080/api/v1/processing/environments/env-1/config", None),
                (
                    "PUT",
                    "http://localhost:8080/api/v1/processing/environments/env-1/config",
                    FIXTURE["updateConfigRequest"],
                ),
                (
                    "GET",
                    f"http://localhost:8080/api/v1/processing/environments/env-1/usage?month=2026-12&organisationId={org_id}",
                    None,
                ),
            ],
        )

    def test_three_way_merge_strategies(self) -> None:
        base = "line1\r\nline2\rline3\nline4\nline5"
        user = "line1\nline2-user\nline3\nline4-agreed\nline5-user"
        new = "line1\nline2\nline3-new\nline4-agreed\nline5-new"

        kept = three_way_merge(base, user, new, PROCESSING_MERGE_KEEP_USER_EDITS)
        self.assertTrue(kept["hasConflicts"])
        self.assertEqual(kept["conflictCount"], 1)
        self.assertEqual(kept["mergedText"], "line1\nline2-user\nline3-new\nline4-agreed\nline5-user")
        self.assertEqual(
            kept["stats"],
            {
                "totalLines": 5,
                "unchangedLines": 1,
                "userEditedLines": 2,
                "newResultLines": 1,
                "conflictLines": 1,
            },
        )

        preferred = three_way_merge(base, user, new, PROCESSING_MERGE_PREFER_NEW_RESULT)
        self.assertEqual(preferred["mergedText"], "line1\nline2-user\nline3-new\nline4-agreed\nline5-new")

        manual = three_way_merge(base, user, new, PROCESSING_MERGE_MANUAL)
        self.assertIn("<<<<<<< USER_EDIT\nline5-user\n=======\nline5-new\n>>>>>>> NEW_RESULT", manual["mergedText"])
        self.assertIn("Line 5: requires manual resolution", manual.get("conflictDetails", ""))


if __name__ == "__main__":
    unittest.main()
