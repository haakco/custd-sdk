"""The alert and app notification webhook signature, against the contract every SDK shares."""

from __future__ import annotations

import base64
import json
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd import (
    CUSTD_NOTIFICATION_SIGNATURE_HEADER,
    CUSTD_NOTIFICATION_TIMESTAMP_HEADER,
    verify_custd_notification_signature,
)

CASES = json.loads(
    (
        pathlib.Path(__file__).resolve().parents[2] / "contract-fixtures" / "custd-notification-signature.json"
    ).read_text()
)["cases"]


class CustdNotificationSignatureTest(unittest.TestCase):
    def test_contract(self) -> None:
        self.assertTrue(CASES)
        for case in CASES:
            with self.subTest(case["name"]):
                got = verify_custd_notification_signature(
                    case["secret"],
                    case["header"],
                    case["timestamp"],
                    base64.b64decode(case["bodyBase64"]),
                    tolerance_seconds=case.get("toleranceSeconds", 300),
                    now=case["nowUnix"],
                )
                self.assertEqual(got, case["valid"])

    def test_refuses_missing_headers(self) -> None:
        case = CASES[0]
        self.assertFalse(
            verify_custd_notification_signature(case["secret"], None, case["timestamp"], b"", now=case["nowUnix"])
        )
        self.assertFalse(
            verify_custd_notification_signature(case["secret"], case["header"], None, b"", now=case["nowUnix"])
        )

    def test_names_the_headers_custd_sends(self) -> None:
        self.assertEqual(CUSTD_NOTIFICATION_SIGNATURE_HEADER, "X-Custd-Signature")
        self.assertEqual(CUSTD_NOTIFICATION_TIMESTAMP_HEADER, "X-Custd-Timestamp")


if __name__ == "__main__":
    unittest.main()
