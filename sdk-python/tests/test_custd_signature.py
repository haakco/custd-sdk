from __future__ import annotations

import hashlib
import hmac
import math
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

import custd
from custd.custd_signature import (
    CUSTD_JOB_SIGNATURE_HEADER,
    CUSTD_JOB_SIGNATURE_PREVIOUS_HEADER,
    verify_custd_signature,
)


def _sign_body(secret: str, signed_at: int, body: bytes) -> str:
    digest = hmac.new(
        secret.encode("utf-8"),
        f"{signed_at}.".encode("ascii") + body,
        hashlib.sha256,
    ).hexdigest()
    return f"t={signed_at},v1={digest}"


class CustdSignatureHardeningTests(unittest.TestCase):
    def test_previous_header_constant_exported(self) -> None:
        self.assertEqual(CUSTD_JOB_SIGNATURE_HEADER, "X-Custd-Job-Signature")
        self.assertEqual(CUSTD_JOB_SIGNATURE_PREVIOUS_HEADER, "X-Custd-Job-Signature-Previous")
        self.assertEqual(custd.CUSTD_JOB_SIGNATURE_PREVIOUS_HEADER, "X-Custd-Job-Signature-Previous")

    def test_dual_header_and_dual_secret_verification(self) -> None:
        body = b'{"jobId":"job-1"}'
        now_unix = 1797600000
        old_secret = "jobsec_old"
        new_secret = "jobsec_new"
        new_header = _sign_body(new_secret, now_unix, body)
        old_header = _sign_body(old_secret, now_unix, body)
        expired_old_header = _sign_body(old_secret, now_unix - 301, body)

        self.assertTrue(
            verify_custd_signature(
                old_secret,
                new_header,
                body,
                now=now_unix,
                previous_header=old_header,
            )
        )
        self.assertTrue(
            verify_custd_signature(
                new_secret,
                old_header,
                body,
                now=now_unix,
                previous_secret=old_secret,
            )
        )
        self.assertTrue(
            verify_custd_signature(
                "jobsec_unrelated",
                new_header,
                body,
                now=now_unix,
                previous_header=old_header,
                previous_secret=old_secret,
            )
        )
        self.assertFalse(
            verify_custd_signature(
                old_secret,
                new_header,
                body,
                now=now_unix,
                previous_header=expired_old_header,
            )
        )
        self.assertFalse(
            verify_custd_signature(
                old_secret,
                new_header,
                b'{"jobId":"job-2"}',
                now=now_unix,
                previous_header=old_header,
            )
        )

    def test_blocks_nan_infinity_and_negative_replay_bypasses(self) -> None:
        body = b'{"jobId":"job-1"}'
        now_unix = 1797600000
        secret = "jobsec_secret"
        fresh_header = _sign_body(secret, now_unix, body)
        ancient_header = _sign_body(secret, now_unix - 86400 * 365, body)

        self.assertFalse(verify_custd_signature(secret, ancient_header, body, now=now_unix, tolerance_seconds=math.nan))
        self.assertFalse(verify_custd_signature(secret, ancient_header, body, now=now_unix, tolerance_seconds=math.inf))
        self.assertFalse(verify_custd_signature(secret, fresh_header, body, now=now_unix, tolerance_seconds=-math.inf))
        self.assertFalse(verify_custd_signature(secret, fresh_header, body, now=now_unix, tolerance_seconds=-1))
        self.assertFalse(verify_custd_signature(secret, ancient_header, body, now=math.nan))
        self.assertFalse(verify_custd_signature(secret, ancient_header, body, now=math.inf))
        self.assertFalse(verify_custd_signature(secret, ancient_header, body, now=-math.inf))

    def test_refuses_none_and_malformed_inputs_without_raising(self) -> None:
        body = b'{"jobId":"job-1"}'
        now_unix = 1797600000
        secret = "jobsec_secret"
        valid_header = _sign_body(secret, now_unix, body)

        self.assertFalse(verify_custd_signature(None, valid_header, body, now=now_unix))  # type: ignore[arg-type]
        self.assertFalse(verify_custd_signature(123, valid_header, body, now=now_unix))  # type: ignore[arg-type]
        self.assertFalse(verify_custd_signature(secret, [valid_header], body, now=now_unix))  # type: ignore[arg-type]
        self.assertFalse(
            verify_custd_signature(secret, None, body, now=now_unix, previous_header=[valid_header])  # type: ignore[arg-type]
        )
        self.assertFalse(
            verify_custd_signature(secret, valid_header, body, now=now_unix, previous_secret=123)  # type: ignore[arg-type]
        )
        self.assertFalse(verify_custd_signature(secret, valid_header, None, now=now_unix))  # type: ignore[arg-type]
        self.assertFalse(verify_custd_signature(secret, valid_header, "not-bytes", now=now_unix))  # type: ignore[arg-type]


if __name__ == "__main__":
    unittest.main()
