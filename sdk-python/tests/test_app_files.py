from __future__ import annotations

import json
import pathlib
import sys
import threading
import time
import unittest
from typing import Any
from urllib.parse import urlsplit

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd import (
    BULK_IMPORT_LOOKUP_CHUNK_SIZE,
    BulkImportItem,
    CustdClient,
    IssuedBucketCredential,
)

EXAMPLES = pathlib.Path(__file__).resolve().parents[2] / "contract-fixtures" / "api" / "examples"


def _ex(name: str) -> dict[str, Any]:
    return dict(json.loads((EXAMPLES / f"{name}.json").read_text(encoding="utf-8"))["maximal"])


class AppFilesTests(unittest.TestCase):
    def test_file_and_bucket_routes_and_headers(self) -> None:
        recorded: list[tuple[str, str, Any, dict[str, str]]] = []
        responses: list[tuple[int, Any]] = [
            (201, _ex("uploadOrganisationFile")),
            (200, _ex("replaceOrganisationFileContent")),
            (200, _ex("listOrganisationFiles")),
            (200, _ex("getOrganisationFile")),
            (201, _ex("createFileDownloadGrant")),
            (200, b"binary-payload"),
            (204, ""),
            (200, _ex("getOrganisationFileUsage")),
            (200, _ex("setOrganisationFileQuota")),
            (200, b"\x1f\x8barchive"),
            (200, _ex("lookupOrganisationFileIdempotencyKeys")),
            (201, _ex("createEnvironmentBucket")),
            (200, _ex("listEnvironmentBuckets")),
            (200, _ex("getEnvironmentBucket")),
            (204, ""),
            (200, _ex("updateEnvironmentBucketVersioning")),
            (200, _ex("listEnvironmentBucketVersions")),
            (200, _ex("restoreEnvironmentBucketObject")),
            (200, _ex("listEnvironmentBucketCredentials")),
            (201, _ex("issueEnvironmentBucketCredential")),
            (204, ""),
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
            if isinstance(payload, bytes):
                return {"status": status, "body": payload}
            return {"status": status, "body": json.dumps(payload) if isinstance(payload, dict) else payload}

        client = CustdClient(base_url="https://custd.example", token="app-tok", admin_transport=transport)
        org_id = "org-1"
        env_id = "env-1"
        file_id = "file-1"
        bucket_id = "bucket-1"

        uploaded = client.files.upload_file(
            org_id,
            b"abc",
            profile="document",
            filename="intake.pdf",
            declared_content_type="application/pdf",
            idempotency_key="idem-1",
            content_sha256="a" * 64,
        )
        self.assertEqual(uploaded["fileId"], "example")

        client.files.replace_file_content(
            org_id,
            file_id,
            b"xyz",
            filename="intake-v2.pdf",
            declared_content_type="application/pdf",
            content_sha256="b" * 64,
        )
        listed = client.files.list_files(org_id, profile="document", limit=5, offset=10)
        self.assertEqual(listed["total"], 1)
        client.files.get_file(org_id, file_id)
        grant = client.files.create_download_grant(org_id, file_id, {"disposition": "attachment", "ttlSeconds": 300})
        self.assertEqual(grant["grantToken"], "example")

        downloaded = client.files.download_file("grant-tok", organisation_id=org_id, environment_id=env_id)
        self.assertEqual(downloaded, b"binary-payload")
        client.files.delete_file(org_id, file_id)

        usage = client.files.get_file_usage(org_id)
        self.assertIn("packageMaxBytes", usage)
        self.assertIn("packageMaxFiles", usage)
        client.files.set_file_quota(org_id, {"maxBytes": 1000, "maxFiles": 10})

        archive = client.files.export_organisation_files(org_id)
        self.assertEqual(archive, b"\x1f\x8barchive")
        client.files.lookup_idempotency_keys(org_id, ["k1"])

        client.files.create_bucket(env_id, {"name": "exports"})
        client.files.list_buckets(env_id)
        client.files.get_bucket(env_id, bucket_id)
        client.files.delete_bucket(env_id, bucket_id)
        client.files.update_bucket_versioning(env_id, bucket_id, {"versioning": "enabled"})
        client.files.list_bucket_versions(
            env_id, bucket_id, prefix="p/", key_marker="k", version_id_marker="v", limit=20
        )
        client.files.restore_bucket_object(env_id, bucket_id, {"key": "k", "versionId": "v", "confirm": True})
        client.files.list_bucket_credentials(env_id, bucket_id)
        cred = client.files.issue_bucket_credential(env_id, bucket_id)
        client.files.revoke_bucket_credential(env_id, bucket_id, "cred-1")

        # Verify secret redaction in repr()
        self.assertIsInstance(cred, IssuedBucketCredential)
        self.assertEqual(cred.secretAccessKey, "example")
        self.assertNotIn("example", repr(cred).split("secretAccessKey=")[1].split(",")[0])
        self.assertIn("[REDACTED]", repr(cred))

        # Upload headers
        self.assertEqual(recorded[0][3]["Idempotency-Key"], "idem-1")
        self.assertEqual(recorded[0][3]["X-Content-SHA256"], "a" * 64)
        self.assertEqual(recorded[0][2], b"abc")

        # Replace content header
        self.assertEqual(recorded[1][3]["X-Content-SHA256"], "b" * 64)

        # Grant download sends NO Authorization header
        self.assertNotIn("Authorization", recorded[5][3])
        self.assertEqual(
            recorded[5][1],
            "https://custd.example/api/v1/files/downloads/grant-tok?organisationId=org-1&environmentId=env-1",
        )
        self.assertEqual(len(recorded), 21)

    def test_lookup_idempotency_keys_rejects_over_500(self) -> None:
        client = CustdClient(
            base_url="https://custd.example",
            token="tok",
            admin_transport=lambda *a: {"status": 200, "body": "{}"},
        )
        with self.assertRaises(ValueError):
            client.files.lookup_idempotency_keys("org-1", [f"k-{i}" for i in range(BULK_IMPORT_LOOKUP_CHUNK_SIZE + 1)])

    def test_bulk_import_files_chunks_skips_and_bounds_concurrency(self) -> None:
        lookup_sizes: list[int] = []
        active = 0
        max_active = 0
        lock = threading.Lock()
        base_file = _ex("uploadOrganisationFile")

        def transport(
            method: str,
            url: str,
            body: Any,
            headers: dict[str, str],
            timeout: float,
        ) -> dict[str, Any]:
            nonlocal active, max_active
            del timeout
            if url.endswith("/lookup-idempotency"):
                keys = list(body["keys"])
                lookup_sizes.append(len(keys))
                matches = [
                    {"idempotencyKey": k, "file": {**base_file, "fileId": f"existing-{k}"}}
                    for k in keys
                    if k.endswith("-0") or k == "k-1"
                ]
                return {"status": 200, "body": json.dumps({"matches": matches})}
            if method == "POST" and urlsplit(url).path.endswith("/files"):
                with lock:
                    active += 1
                    max_active = max(max_active, active)
                try:
                    time.sleep(0.002)
                    key = headers["Idempotency-Key"]
                    if key == "k-fail":
                        return {"status": 500, "body": json.dumps({"title": "boom", "status": 500})}
                    return {"status": 201, "body": json.dumps({**base_file, "fileId": f"new-{key}"})}
                finally:
                    with lock:
                        active -= 1
            raise AssertionError(f"unexpected {method} {url}")

        client = CustdClient(base_url="https://custd.example", token="tok", admin_transport=transport)
        items = [BulkImportItem(idempotency_key=f"k-{i}", data=b"x", filename=f"{i}.bin") for i in range(505)]
        items.append(BulkImportItem(idempotency_key="k-fail", data=b"bad", filename="bad.bin"))

        result = client.files.bulk_import_files("org-1", items, concurrency=4)
        self.assertEqual(lookup_sizes, [500, 6])
        self.assertEqual(result.total, 506)
        self.assertEqual(result.skipped, 2)  # k-0, k-1
        self.assertEqual(result.failed, 1)
        self.assertEqual(result.uploaded, 506 - 2 - 1)
        self.assertLessEqual(max_active, 4)
        self.assertEqual(result.results[0].status, "skipped")
        self.assertEqual(result.results[-1].status, "failed")


if __name__ == "__main__":
    unittest.main()
