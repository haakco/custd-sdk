"""Reads the visitor's address of a request Custd passed to a hosted app."""

from __future__ import annotations

import base64
import binascii
import ipaddress
import re
import time

__all__ = [
    "CUSTD_TRUSTED_PROXY_CIDRS_ENV",
    "CUSTD_VISITOR_ADDRESS_HEADER",
    "CUSTD_VISITOR_PUBLIC_KEY_ENV",
    "forwarded_visitor_address",
    "verify_custd_visitor_address",
]

CUSTD_VISITOR_ADDRESS_HEADER = "X-Custd-Visitor-Address"
CUSTD_VISITOR_PUBLIC_KEY_ENV = "CUSTD_VISITOR_PUBLIC_KEY"
CUSTD_TRUSTED_PROXY_CIDRS_ENV = "CUSTD_TRUSTED_PROXY_CIDRS"

_TOLERANCE_SECONDS = 300
_SIGNATURE_CONTEXT = "custd-visitor-address-v1"
_HEADER_PATTERN = re.compile(r"t=([0-9]{1,15}),ip=([0-9a-fA-F:.]{2,45}),v1=([0-9a-f]{128})")


def verify_custd_visitor_address(
    public_key: str | None,
    environment_id: str | None,
    header: str | None,
    *,
    tolerance_seconds: float = _TOLERANCE_SECONDS,
    now: float | None = None,
) -> str | None:
    """Return the visitor's address when Custd signed it for this environment recently.

    ``public_key`` is the app's ``CUSTD_VISITOR_PUBLIC_KEY``, ``environment_id`` its ``CUSTD_ENVIRONMENT_ID`` and
    ``header`` the ``X-Custd-Visitor-Address`` header exactly as received. None for anything else, including a missing
    or malformed value. Needs the ``visitor`` extra: ``pip install "custd-sdk[visitor]"``.
    """
    from cryptography.exceptions import InvalidSignature
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey

    match = _HEADER_PATTERN.fullmatch(header) if isinstance(header, str) else None
    if match is None or not environment_id or not isinstance(public_key, str):
        return None
    signed_at, address, signature = match.groups()
    current = time.time() if now is None else now
    if not abs(int(current) - int(signed_at)) <= tolerance_seconds:
        return None
    message = "\n".join((_SIGNATURE_CONTEXT, environment_id, signed_at, address)).encode()
    try:
        key = Ed25519PublicKey.from_public_bytes(base64.b64decode(public_key, validate=True))
        key.verify(bytes.fromhex(signature), message)
    except (binascii.Error, ValueError, InvalidSignature):
        return None
    return address


def forwarded_visitor_address(forwarded_for: str | None, trusted_proxy_cidrs: str | None) -> str | None:
    """Return the visitor's address from ``X-Forwarded-For``.

    That is the last entry that is not one of the platform's proxies (``CUSTD_TRUSTED_PROXY_CIDRS``: comma-separated
    ranges or addresses). Entries before it are the caller's own claim and are ignored. None when there is no such
    entry, or when an entry or a range cannot be read.
    """
    try:
        trusted = [
            ipaddress.ip_network(entry.strip(), strict=False)
            for entry in (trusted_proxy_cidrs or "").split(",")
            if entry.strip()
        ]
        for entry in reversed((forwarded_for or "").split(",")):
            text = entry.strip()
            if "%" in text:
                return None
            address = ipaddress.ip_address(text)
            if not any(address in network for network in trusted):
                return text
    except ValueError:
        return None
    return None
