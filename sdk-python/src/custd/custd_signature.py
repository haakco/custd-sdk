"""Checks the signature Custd puts on webhook deliveries and durable job calls."""

from __future__ import annotations

import hashlib
import hmac
import math
import re
import time

__all__ = [
    "CUSTD_JOB_SIGNATURE_HEADER",
    "CUSTD_JOB_SIGNATURE_PREVIOUS_HEADER",
    "CUSTD_WEBHOOK_SIGNATURE_HEADER",
    "DEFAULT_SIGNATURE_TOLERANCE_SECONDS",
    "verify_custd_signature",
]

CUSTD_WEBHOOK_SIGNATURE_HEADER = "X-Custd-Webhook-Signature"
CUSTD_JOB_SIGNATURE_HEADER = "X-Custd-Job-Signature"
CUSTD_JOB_SIGNATURE_PREVIOUS_HEADER = "X-Custd-Job-Signature-Previous"
DEFAULT_SIGNATURE_TOLERANCE_SECONDS = 300

_SIGNATURE_PATTERN = re.compile(r"t=([0-9]{1,15}),v1=([0-9a-f]{64})")


def _verify_single_header(
    header: object,
    secrets: list[str],
    body: bytes,
    current: int,
    tolerance_seconds: float,
) -> bool:
    if not isinstance(header, str):
        return False
    match = _SIGNATURE_PATTERN.fullmatch(header)
    if match is None:
        return False
    signed_at, signature = match.groups()
    if abs(current - int(signed_at)) > tolerance_seconds:
        return False
    message = signed_at.encode("ascii") + b"." + body
    return any(
        hmac.compare_digest(hmac.new(secret.encode("utf-8"), message, hashlib.sha256).hexdigest(), signature)
        for secret in secrets
    )


def verify_custd_signature(
    secret: str,
    header: str | None,
    body: bytes,
    *,
    tolerance_seconds: float = DEFAULT_SIGNATURE_TOLERANCE_SECONDS,
    now: float | None = None,
    previous_header: str | None = None,
    previous_secret: str | None = None,
) -> bool:
    """Report whether Custd signed this body recently.

    ``secret`` is the webhook's signing secret or the environment's job signing secret, ``header`` the signature
    header exactly as received, and ``body`` the raw request bytes before any JSON parsing. During a durable job
    signing secret rotation, callers may also pass ``previous_header`` (``X-Custd-Job-Signature-Previous``) and/or
    ``previous_secret``. The signed time may be ``tolerance_seconds`` from now, either way. False for anything
    malformed.
    """
    if not isinstance(secret, str):
        return False
    if previous_secret is not None and not isinstance(previous_secret, str):
        return False
    if not isinstance(body, (bytes, bytearray)):
        return False
    if (
        isinstance(tolerance_seconds, bool)
        or not isinstance(tolerance_seconds, (int, float))
        or not math.isfinite(tolerance_seconds)
        or tolerance_seconds < 0
    ):
        return False
    now_value: float = time.time() if now is None else now
    if isinstance(now_value, bool) or not isinstance(now_value, (int, float)) or not math.isfinite(now_value):
        return False
    current = int(now_value)

    secrets = [candidate for candidate in (secret, previous_secret) if isinstance(candidate, str) and candidate]
    if not secrets:
        return False

    raw_body = bytes(body)
    return _verify_single_header(header, secrets, raw_body, current, tolerance_seconds) or _verify_single_header(
        previous_header, secrets, raw_body, current, tolerance_seconds
    )
