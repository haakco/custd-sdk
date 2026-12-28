"""The download header every FakeCustd shares with Custd."""

from __future__ import annotations

import json
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd.testing import FakeCustd

FIXTURE = pathlib.Path(__file__).resolve().parents[2] / "contract-fixtures" / "file-download-disposition.json"


class FakeFileDownloadTest(unittest.TestCase):
    def test_names_the_downloaded_file_as_custd_does(self) -> None:
        fake = FakeCustd()
        files = fake.client().app.files
        for case in json.loads(FIXTURE.read_text())["cases"]:
            with self.subTest(case["filename"]):
                uploaded = files.upload_file("org-1", b"%PDF-1.7", filename=case["filename"])
                grant = files.create_download_grant("org-1", uploaded["fileId"], {"disposition": "attachment"})
                answer = fake.admin_transport(
                    "GET", f"{fake.api_url}/api/v1/files/downloads/{grant['grantToken']}", None, {}, 5
                )
                self.assertEqual(answer["headers"]["content-disposition"], case["header"])


if __name__ == "__main__":
    unittest.main()
