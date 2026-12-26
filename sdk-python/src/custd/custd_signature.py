"""Checks the signature Custd puts on webhook deliveries and durable job calls."""

from __future__ import annotations

import hashlib
import hmac
import re
import time

__all__ = [
    "CUSTD_JOB_SIGNATURE_HEADER",
    "CUSTD_WEBHOOK_SIGNATURE_HEADER",
    "DEFAULT_SIGNATURE_TOLERANCE_SECONDS",
    "verify_custd_signature",
]

CUSTD_WEBHOOK_SIGNATURE_HEADER = "X-Custd-Webhook-Signature"
CUSTD_JOB_SIGNATURE_HEADER = "X-Custd-Job-Signature"
DEFAULT_SIGNATURE_TOLERANCE_SECONDS = 300

_SIGNATURE_PATTERN = re.compile(r"t=([0-9]{1,15}),v1=([0-9a-f]{64})")


def verify_custd_signature(
    secret: str,
    header: str | None,
    body: bytes,
    *,
    tolerance_seconds: float = DEFAULT_SIGNATURE_TOLERANCE_SECONDS,
    now: float | None = None,
) -> bool:
    """Report whether Custd signed this body recently.

    ``secret`` is the webhook's signing secret or the environment's job signing secret, ``header`` the signature
    header exactly as received, and ``body`` the raw request bytes before any JSON parsing. The signed time may be
    ``tolerance_seconds`` from now, either way. False for anything malformed.
    """
    match = _SIGNATURE_PATTERN.fullmatch(header or "")
    if match is None or not secret:
        return False
    signed_at, signature = match.groups()
    current = int(time.time() if now is None else now)
    if abs(current - int(signed_at)) > tolerance_seconds:
        return False
    expected = hmac.new(secret.encode("utf-8"), signed_at.encode("ascii") + b"." + body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)
