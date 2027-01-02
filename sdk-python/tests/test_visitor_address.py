"""The visitor address calls against the contract every SDK shares."""

from __future__ import annotations

import json
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd import forwarded_visitor_address, verify_custd_visitor_address

FIXTURE = json.loads(
    (pathlib.Path(__file__).resolve().parents[2] / "contract-fixtures" / "custd-visitor-address.json").read_text()
)


class VisitorAddressContractTest(unittest.TestCase):
    def test_verifies_the_signed_header(self) -> None:
        self.assertTrue(FIXTURE["cases"])
        for case in FIXTURE["cases"]:
            with self.subTest(case["name"]):
                address = verify_custd_visitor_address(
                    case["publicKey"], case["environmentId"], case["header"], now=case["nowUnix"]
                )
                self.assertEqual(address, case["address"])

    def test_answers_nothing_for_a_missing_header_or_setting(self) -> None:
        self.assertIsNone(verify_custd_visitor_address(None, None, None))

    def test_reads_the_forwarded_chain(self) -> None:
        self.assertTrue(FIXTURE["forwarded"])
        for case in FIXTURE["forwarded"]:
            with self.subTest(case["name"]):
                address = forwarded_visitor_address(case["forwardedFor"], case["trustedProxyCidrs"])
                self.assertEqual(address, case["address"])


if __name__ == "__main__":
    unittest.main()
