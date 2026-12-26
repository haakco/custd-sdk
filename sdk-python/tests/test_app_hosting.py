"""App hosting removal names what it removes, and its status carries the receipt."""

import json
import pathlib
import sys
import unittest
from typing import Any

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd import CustdClient
from custd.app_hosting import AppHostingDeclaration

ENV: Any = {"companySlug": "acme", "projectEnvironmentUuid": "env-1"}
STATUS = {
    "state": "removing",
    "declaredRevision": 1,
    "appliedRevision": 1,
    "attempts": 0,
    "deployPending": False,
    "removalRequested": True,
    "running": False,
    "removal": {"reference": "ref-1", "dataRecoverableUntil": "2027-01-01T00:00:00Z"},
}


class AppHostingRemovalTest(unittest.TestCase):
    def test_remove_sends_the_confirmation_and_reads_the_receipt(self) -> None:
        sent: list[tuple[str, str]] = []

        def transport(method: str, url: str, payload: Any, headers: Any, timeout: Any) -> dict[str, Any]:
            sent.append((method, url))
            return {"status": 202, "body": STATUS}

        hosting = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport).app_hosting
        with self.assertRaises(ValueError):
            hosting.remove(ENV, " ")
        status = hosting.remove(ENV, "env-1")
        self.assertEqual(
            sent,
            [("DELETE", "http://localhost:8080/api/v1/app-hosting/companies/acme/environments/env-1?confirm=env-1")],
        )
        self.assertEqual(status["removal"]["reference"], "ref-1")
        self.assertEqual(status["removal"].get("dataRecoverableUntil"), "2027-01-01T00:00:00Z")

    def test_a_database_export_names_a_backup_source_only_when_given(self) -> None:
        payloads: list[Any] = []

        def transport(method: str, url: str, payload: Any, headers: Any, timeout: Any) -> dict[str, Any]:
            payloads.append(payload)
            return {"status": 201, "body": "{}"}

        hosting = CustdClient(base_url="http://localhost:8080", token="t", admin_transport=transport).app_hosting
        hosting.request_database_export(ENV)
        hosting.request_database_export(ENV, "source-1")

        self.assertEqual([None, {"sourceId": "source-1"}], payloads)

    def test_log_history_database_restore_and_schedules(self) -> None:
        sent: list[tuple[str, str, Any]] = []

        def transport(method: str, url: str, payload: Any, headers: Any, timeout: Any) -> dict[str, Any]:
            sent.append((method, url, payload))
            return {"status": 200, "body": {}}

        hosting = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport).app_hosting
        hosting.log_history(ENV, {"start": "2026-12-08T10:00:00Z", "end": "2026-12-08T11:00:00Z", "limit": 50})
        with self.assertRaises(ValueError):
            hosting.request_database_restore(ENV, {"exportId": " ", "confirm": True})
        hosting.request_database_restore(ENV, {"exportId": "exp-1", "confirm": True})
        with self.assertRaises(ValueError):
            hosting.database_restore(ENV, " ")
        hosting.database_restore(ENV, "res-1")
        hosting.schedules(ENV)
        with self.assertRaises(ValueError):
            hosting.schedule_run_log(ENV, " ")
        hosting.schedule_run_log(ENV, "run-1")
        with self.assertRaises(ValueError):
            hosting.pause_schedule(ENV, " ")
        hosting.pause_schedule(ENV, "cleanup")
        hosting.resume_schedule(ENV, "cleanup")
        hosting.run_schedule_now(ENV, "cleanup")

        base = "http://localhost:8080/api/v1/app-hosting/companies/acme/environments/env-1"
        self.assertEqual(
            sent,
            [
                (
                    "GET",
                    f"{base}/log-history?start=2026-12-08T10%3A00%3A00Z&end=2026-12-08T11%3A00%3A00Z&limit=50",
                    None,
                ),
                ("POST", f"{base}/database-restores", {"exportId": "exp-1", "confirm": True}),
                ("GET", f"{base}/database-restores/res-1", None),
                ("GET", f"{base}/schedules", None),
                ("GET", f"{base}/schedules/runs/run-1/log", None),
                ("POST", f"{base}/schedules/cleanup/pause", None),
                ("POST", f"{base}/schedules/cleanup/resume", None),
                ("POST", f"{base}/schedules/cleanup/run", None),
            ],
        )


class AppHostingDomainTest(unittest.TestCase):
    def test_reads_the_company_domain_and_a_domain_without_one(self) -> None:
        body = {
            "domains": [
                {
                    "id": "d1",
                    "hostname": "app.example.com",
                    "target": "pages",
                    "state": "proof_needed",
                    "main": True,
                    "companyDomain": "example.com",
                    "records": [
                        {
                            "purpose": "ownership",
                            "type": "TXT",
                            "name": "_custd-challenge.example.com",
                            "value": "custd-domain-verification=tok",
                        }
                    ],
                },
                {
                    "id": "d2",
                    "hostname": "api.example.org",
                    "target": "server",
                    "state": "proof_needed",
                    "main": False,
                    "records": [],
                },
            ]
        }

        def transport(method: str, url: str, payload: Any, headers: Any, timeout: Any) -> dict[str, Any]:
            return {"status": 200, "body": body}

        hosting = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport).app_hosting
        covered, unknown = hosting.domains(ENV)["domains"]
        self.assertEqual("example.com", covered.get("companyDomain"))
        self.assertEqual("_custd-challenge.example.com", covered["records"][0]["name"])
        self.assertNotIn("companyDomain", unknown)
        self.assertEqual([], unknown["records"])


class AppHostingDatabaseExportTest(unittest.TestCase):
    def test_reads_source_label_captured_at_restorable_and_legacy_exports(self) -> None:
        body = {
            "exports": [
                {
                    "id": "exp-1",
                    "status": "ready",
                    "format": "pg_dump_custom",
                    "restoreTool": "pg_restore",
                    "downloadable": True,
                    "sourceLabel": "scheduled-backup",
                    "capturedAt": "2026-12-15T10:30:00Z",
                    "restorable": True,
                },
                {
                    "id": "exp-2",
                    "status": "ready",
                    "format": "pg_dump_custom",
                    "restoreTool": "pg_restore",
                    "downloadable": True,
                },
            ]
        }

        def transport(method: str, url: str, payload: Any, headers: Any, timeout: Any) -> dict[str, Any]:
            return {"status": 200, "body": body}

        hosting = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport).app_hosting
        full, legacy = hosting.database_exports(ENV)["exports"]
        self.assertEqual("scheduled-backup", full.get("sourceLabel"))
        self.assertEqual("2026-12-15T10:30:00Z", full.get("capturedAt"))
        self.assertTrue(full.get("restorable"))
        self.assertNotIn("sourceLabel", legacy)
        self.assertNotIn("capturedAt", legacy)
        self.assertNotIn("restorable", legacy)


class AppHostingOrgDatabasesTest(unittest.TestCase):
    def test_org_databases_and_storage_contract(self) -> None:
        fixture_path = pathlib.Path(__file__).resolve().parents[2] / "contract-fixtures" / "app-hosting.json"
        fixture = json.loads(fixture_path.read_text(encoding="utf-8"))
        decl: AppHostingDeclaration = fixture["declaration"]
        self.assertTrue(decl["database"]["perOrganisation"])
        self.assertEqual(8, decl["database"]["storageGib"])
        self.assertEqual("/data/scratch", decl["storage"][0]["mountPath"])

        calls: list[tuple[str, str]] = []

        def transport(method: str, url: str, payload: Any, headers: Any, timeout: Any) -> dict[str, Any]:
            calls.append((method, url))
            if url.endswith("/org-databases") and method == "GET":
                return {"status": 200, "body": fixture["orgDatabaseList"]}
            if "/migrations/" in url or url.endswith("/migrate"):
                return {"status": 200, "body": fixture["fleetMigration"]}
            if url.endswith("/restore"):
                return {"status": 202, "body": fixture["scopedRestore"]}
            return {"status": 200, "body": fixture["orgDatabase"]}

        hosting = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport).app_hosting
        with self.assertRaises(ValueError):
            hosting.ensure_org_database(ENV, " ")
        self.assertEqual(1, len(hosting.list_org_databases(ENV)["orgDatabases"]))
        org = hosting.ensure_org_database(ENV, "org-1")
        self.assertTrue(org["readyForTraffic"])
        hosting.org_database(ENV, "org-1")
        self.assertEqual("completed", hosting.start_org_database_fleet_migration(ENV, "5")["state"])
        hosting.org_database_fleet_migration(ENV, "mig-1")
        hosting.retry_org_database_fleet_migration(ENV, "mig-1")
        restored = hosting.restore_org_database(ENV, "org-1", fixture["scopedRestoreRequest"])
        self.assertEqual("queued", restored["status"])
        hosting.retire_org_database(ENV, "org-1", fixture["retireRequest"])
        self.assertEqual(8, len(calls))


class AppHostingBucketVersioningTest(unittest.TestCase):
    def test_bucket_versions_restore_and_resources_versioning(self) -> None:
        sent: list[tuple[str, str, Any]] = []
        page_body = {
            "versions": [
                {
                    "key": "uploads/a.pdf",
                    "versionId": "v1",
                    "isLatest": True,
                    "isDeleteMarker": False,
                    "size": 42,
                    "lastModified": "2026-12-17T06:00:00Z",
                    "etag": '"abc"',
                }
            ],
            "nextKeyMarker": "uploads/a.pdf",
            "nextVersionIdMarker": "v1",
            "truncated": True,
        }
        restore_body = {
            "key": "uploads/a.pdf",
            "sourceVersionId": "v1",
            "restoredVersionId": "v2",
            "etag": '"abc"',
            "restoredAt": "2026-12-17T06:05:00Z",
        }
        resources_body = {
            "databases": [],
            "buckets": [
                {
                    "name": "b1",
                    "status": "ready",
                    "capacityBytes": 1073741824,
                    "usageStale": False,
                    "versioning": {
                        "mode": "enabled",
                        "noncurrentRetentionDays": 30,
                        "state": "applied",
                        "appliedMode": "enabled",
                        "appliedRetentionDays": 30,
                        "appliedAt": "2026-12-17T06:00:00Z",
                    },
                }
            ],
        }

        def transport(method: str, url: str, payload: Any, headers: Any, timeout: Any) -> dict[str, Any]:
            sent.append((method, url, payload))
            if "/bucket/versions" in url:
                return {"status": 200, "body": page_body}
            if "/bucket/restore" in url:
                return {"status": 200, "body": restore_body}
            return {"status": 200, "body": resources_body}

        hosting = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport).app_hosting
        with self.assertRaises(ValueError):
            hosting.list_bucket_versions(ENV, {"limit": -1})
        page = hosting.list_bucket_versions(
            ENV,
            {"prefix": "uploads/", "keyMarker": "uploads/a", "versionIdMarker": "v0", "limit": 25},
        )
        self.assertTrue(page["truncated"])
        self.assertEqual("v1", page["versions"][0]["versionId"])

        with self.assertRaises(ValueError):
            hosting.restore_bucket_object(ENV, {"key": " ", "versionId": "v1", "confirm": True})
        with self.assertRaises(ValueError):
            hosting.restore_bucket_object(ENV, {"key": "uploads/a.pdf", "versionId": " ", "confirm": True})
        restored = hosting.restore_bucket_object(ENV, {"key": "uploads/a.pdf", "versionId": "v1", "confirm": True})
        self.assertEqual("v2", restored.get("restoredVersionId"))

        res = hosting.resources(ENV)
        self.assertEqual("applied", res["buckets"][0]["versioning"]["state"])

        decl: AppHostingDeclaration = {
            "bucket": {"packageGib": 10, "versioning": "enabled", "noncurrentRetentionDays": 30},
            "server": {
                "repositorySelectionUuid": "sel-1",
                "runtime": "node",
                "installCommand": ["npx", "--yes", "pnpm@12.18.0", "install", "--frozen-lockfile"],
                "runCommand": ["node", "server.js"],
                "healthPath": "/health",
                "resources": {"cpuRequestMillicores": 100, "memoryRequestMib": 128},
                "port": 8080,
            },
        }
        self.assertEqual(5, len(decl["server"]["installCommand"]))
        self.assertEqual("enabled", decl["bucket"]["versioning"])
        self.assertEqual(30, decl["bucket"]["noncurrentRetentionDays"])

        base = "http://localhost:8080/api/v1/app-hosting/companies/acme/environments/env-1"
        self.assertEqual(
            sent,
            [
                (
                    "GET",
                    f"{base}/bucket/versions?prefix=uploads%2F&keyMarker=uploads%2Fa&versionIdMarker=v0&limit=25",
                    None,
                ),
                ("POST", f"{base}/bucket/restore", {"key": "uploads/a.pdf", "versionId": "v1", "confirm": True}),
                ("GET", f"{base}/resources", None),
            ],
        )


if __name__ == "__main__":
    unittest.main()
