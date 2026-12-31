"""Checks the signature Custd puts on webhook deliveries and durable job calls."""

from __future__ import annotations

import hashlib
import hmac
import math
import re
import time
from typing import TypeGuard

__all__ = [
    "CUSTD_JOB_SIGNATURE_HEADER",
    "CUSTD_JOB_SIGNATURE_PREVIOUS_HEADER",
    "CUSTD_NOTIFICATION_SIGNATURE_HEADER",
    "CUSTD_NOTIFICATION_TIMESTAMP_HEADER",
    "CUSTD_WEBHOOK_SIGNATURE_HEADER",
    "CUSTD_WORKFLOW_SIGNATURE_HEADER",
    "CUSTD_WORKFLOW_SIGNATURE_PREVIOUS_HEADER",
    "DEFAULT_SIGNATURE_TOLERANCE_SECONDS",
    "verify_custd_notification_signature",
    "verify_custd_signature",
]

CUSTD_WEBHOOK_SIGNATURE_HEADER = "X-Custd-Webhook-Signature"
CUSTD_JOB_SIGNATURE_HEADER = "X-Custd-Job-Signature"
CUSTD_JOB_SIGNATURE_PREVIOUS_HEADER = "X-Custd-Job-Signature-Previous"
CUSTD_WORKFLOW_SIGNATURE_HEADER = "X-Custd-Workflow-Signature"
CUSTD_WORKFLOW_SIGNATURE_PREVIOUS_HEADER = "X-Custd-Workflow-Signature-Previous"
CUSTD_NOTIFICATION_SIGNATURE_HEADER = "X-Custd-Signature"
CUSTD_NOTIFICATION_TIMESTAMP_HEADER = "X-Custd-Timestamp"
DEFAULT_SIGNATURE_TOLERANCE_SECONDS = 300

_SIGNATURE_PATTERN = re.compile(r"t=([0-9]{1,15}),v1=([0-9a-f]{64})")
_NOTIFICATION_SIGNATURE_PATTERN = re.compile(r"v1=([0-9a-f]{64})")
_NOTIFICATION_TIMESTAMP_PATTERN = re.compile(r"[0-9]{1,15}")


def _is_number(value: object) -> TypeGuard[float]:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def _is_signed(
    secrets: tuple[object, ...],
    signed_at: str,
    signature: str,
    body: object,
    tolerance_seconds: object,
    now: object,
) -> bool:
    """Check what every Custd signature is checked against, whichever headers carry it."""
    current = time.time() if now is None else now
    if not isinstance(body, (bytes, bytearray)) or not _is_number(tolerance_seconds) or not _is_number(current):
        return False
    if tolerance_seconds < 0 or abs(int(current) - int(signed_at)) > tolerance_seconds:
        return False
    message = signed_at.encode("ascii") + b"." + bytes(body)
    return any(
        hmac.compare_digest(hmac.new(secret.encode("utf-8"), message, hashlib.sha256).hexdigest(), signature)
        for secret in secrets
        if isinstance(secret, str) and secret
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
    if not isinstance(secret, str) or not isinstance(previous_secret, (str, type(None))):
        return False
    for candidate in (header, previous_header):
        match = _SIGNATURE_PATTERN.fullmatch(candidate) if isinstance(candidate, str) else None
        if match and _is_signed((secret, previous_secret), match[1], match[2], body, tolerance_seconds, now):
            return True
    return False


def verify_custd_notification_signature(
    secret: str,
    header: str | None,
    timestamp: str | None,
    body: bytes,
    *,
    tolerance_seconds: float = DEFAULT_SIGNATURE_TOLERANCE_SECONDS,
    now: float | None = None,
) -> bool:
    """Report whether Custd signed this alert or app notification webhook recently.

    ``secret`` is the webhook's signing secret, ``header`` and ``timestamp`` the ``X-Custd-Signature`` and
    ``X-Custd-Timestamp`` headers exactly as received, and ``body`` the raw request bytes before any JSON parsing.
    The signed time may be ``tolerance_seconds`` from now, either way. False for anything malformed.
    """
    if not isinstance(header, str) or not isinstance(timestamp, str):
        return False
    match = _NOTIFICATION_SIGNATURE_PATTERN.fullmatch(header)
    if match is None or _NOTIFICATION_TIMESTAMP_PATTERN.fullmatch(timestamp) is None:
        return False
    return _is_signed((secret,), timestamp, match[1], body, tolerance_seconds, now)
