"""How requests are sent, how streams are read and how request IDs are recorded."""

import hashlib
import json
import re
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Callable, Iterator, Mapping
from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass
from typing import Any, Protocol, TypedDict

from .errors import ANSWER_REQUEST_ID, RequestError, RetryableError

__all__ = [
    "MetadataRecorder",
    "record_metadata",
]

TransportResult = dict[str, Any]
# The payload is a JSON object, or the verbatim bytes of an upload whose Content-Type header names it.
AdminTransport = Callable[[str, str, dict[str, Any] | bytes | None, dict[str, str], float], TransportResult]


class ReadableBody(Protocol):
    def read(self, size: int, /) -> bytes: ...

    def close(self) -> None: ...


class BinaryWriter(Protocol):
    """Where a streamed download is written: an open binary file, ``io.BytesIO`` or a socket wrapper."""

    def write(self, data: bytes, /) -> object: ...


@dataclass(frozen=True)
class AdminStream:
    """An open answer whose body is read in chunks; ``headers`` keys are lower case."""

    status: int
    headers: dict[str, str]
    body: ReadableBody


# Opens a body-less request and returns the answer unread, so a download is copied, never buffered.
AdminStreamTransport = Callable[[str, str, dict[str, str], float], AdminStream]
STREAM_CHUNK_BYTES = 64 * 1024
# An error answer is a small problem document; more than this is not read.
STREAM_ERROR_BODY_LIMIT = 64 * 1024
REQUEST_ID_HEADER = "x-request-id"


@dataclass
class MetadataRecorder:
    """The server's ``X-Request-Id`` for the last answer made under ``record_metadata``; "" when none came."""

    request_id: str = ""


_METADATA_RECORDER: ContextVar[MetadataRecorder | None] = ContextVar("custd_metadata_recorder", default=None)


@contextmanager
def record_metadata() -> Iterator[MetadataRecorder]:
    """Record the request ID of every answer, refusals included, made inside the ``with`` block.

    It lets a caller quote the request the server logged without any method returning metadata::

        with record_metadata() as recorder:
            client.admin.machine_access.get()
        print(recorder.request_id)
    """
    recorder = MetadataRecorder()
    token = _METADATA_RECORDER.set(recorder)
    try:
        yield recorder
    finally:
        _METADATA_RECORDER.reset(token)


def record_request_id(headers: object) -> None:
    request_id = ""
    if isinstance(headers, Mapping):
        request_id = next(
            (str(value) for name, value in headers.items() if str(name).lower() == REQUEST_ID_HEADER and value), ""
        )
    ANSWER_REQUEST_ID.set(request_id)
    recorder = _METADATA_RECORDER.get()
    if recorder is not None and request_id:
        recorder.request_id = request_id


def recording_admin_transport(transport: AdminTransport) -> AdminTransport:
    def send(
        method: str, url: str, payload: dict[str, Any] | bytes | None, headers: dict[str, str], timeout: float
    ) -> TransportResult:
        result = transport(method, url, payload, headers, timeout)
        record_request_id(result.get("headers"))
        return result

    return send


def recording_stream_transport(transport: AdminStreamTransport) -> AdminStreamTransport:
    def open_stream(method: str, url: str, headers: dict[str, str], timeout: float) -> AdminStream:
        stream = transport(method, url, headers, timeout)
        record_request_id(stream.headers)
        return stream

    return open_stream


class VerifiedDownload(TypedDict):
    """A file download written to the caller's writer after its length and SHA-256 matched the server's
    Content-Length and X-Checksum-SHA256; ``requestId`` is "" when the server sent none."""

    contentType: str
    checksumSha256: str
    byteSize: int
    requestId: str


def read_refusal(stream: AdminStream) -> str:
    """Read an error answer's body, bounded, and close it."""
    try:
        return stream.body.read(STREAM_ERROR_BODY_LIMIT).decode("utf-8", errors="replace")
    finally:
        stream.body.close()


def write_verified_download(stream: AdminStream, writer: BinaryWriter, operation: str) -> VerifiedDownload:
    """Copy a file download into ``writer``, hashing it as it copies, and close its body.

    A response without a valid Content-Length and X-Checksum-SHA256 is refused before anything is written.
    When the copied bytes do not match them a ValueError is raised after the copy, so ``writer`` then holds
    an unverified file the caller must discard. ``operation`` names the download in each error.
    """
    try:
        length_header = stream.headers.get("content-length", "").strip()
        if re.fullmatch(r"[0-9]+", length_header) is None:
            raise ValueError(f"custd: {operation} content length is invalid")
        checksum = stream.headers.get("x-checksum-sha256", "").strip().lower()
        if re.fullmatch(r"[0-9a-f]{64}", checksum) is None:
            raise ValueError(f"custd: {operation} checksum header is invalid")
        byte_size = int(length_header)
        written, digest = copy_stream(stream, writer, byte_size + 1)
    finally:
        stream.body.close()
    if written != byte_size:
        raise ValueError(f"custd: {operation} content length mismatch")
    if digest != checksum:
        raise ValueError(f"custd: {operation} checksum mismatch")
    return {
        "contentType": stream.headers.get("content-type", ""),
        "checksumSha256": checksum,
        "byteSize": byte_size,
        "requestId": stream.headers.get(REQUEST_ID_HEADER, ""),
    }


def copy_stream(stream: AdminStream, writer: BinaryWriter, limit: int | None = None) -> tuple[int, str]:
    """Copy at most ``limit`` (else every) body byte into ``writer``; return the count and SHA-256 hex."""
    digest = hashlib.sha256()
    written = 0
    while limit is None or written < limit:
        size = STREAM_CHUNK_BYTES if limit is None else min(STREAM_CHUNK_BYTES, limit - written)
        chunk = stream.body.read(size)
        if not chunk:
            break
        writer.write(chunk)
        digest.update(chunk)
        written += len(chunk)
    return written, digest.hexdigest()


def assert_secure_or_local_http(raw_url: str, field: str) -> None:
    parsed = urllib.parse.urlparse(raw_url)
    if parsed.scheme == "https":
        return
    if parsed.scheme == "http" and parsed.hostname in (
        "localhost",
        "127.0.0.1",
        "::1",
        "host.docker.internal",
    ):
        return
    raise ValueError(f"custd: {field} must use https unless it targets localhost")


def _send_admin(
    method: str,
    url: str,
    payload: dict[str, Any] | bytes | None,
    headers: dict[str, str],
    timeout: float,
) -> TransportResult:
    data = None
    if isinstance(payload, bytes):
        data = payload
    elif payload is not None:
        data = json.dumps(payload).encode("utf-8")
    request = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            parsed_path = urllib.parse.urlsplit(url).path
            is_binary = "/artifacts/" in url or (
                method == "GET"
                and (
                    url.endswith("/api/v1/app/profile/photo")
                    or parsed_path.startswith(("/api/v1/files/downloads/", "/api/v1/support/downloads/"))
                    or headers.get("Accept") == "application/zip"
                    or (parsed_path.startswith("/api/v1/files/organisations/") and parsed_path.endswith("/export"))
                )
            )
            if headers.get("Accept") == "text/csv":
                is_binary = True
                limit = 1024 * 1024
            else:
                limit = 64 * 1024 * 1024
            declared = response.headers.get("Content-Length") if is_binary else None
            if declared is not None and declared.isdigit() and int(declared) > limit:
                raise RequestError(f"custd: binary admin response exceeds {limit} bytes")
            raw = response.read(limit + 1) if is_binary else response.read()
            if is_binary and len(raw) > limit:
                raise RequestError(f"custd: binary admin response exceeds {limit} bytes")
            body = raw if is_binary else raw.decode("utf-8")
            response_headers = {str(key): str(value) for key, value in response.headers.items()}
            return {"status": response.status, "body": body, "headers": response_headers}
    except urllib.error.HTTPError as err:
        with err:
            return {
                "status": err.code,
                "body": err.read().decode("utf-8"),
                "headers": {str(key): str(value) for key, value in err.headers.items()},
            }
    except urllib.error.URLError as err:
        raise RetryableError(f"custd: admin request failed: {err}") from err


# Every answer records its request ID, so a refusal built from it carries the ID to quote.
default_admin_transport = recording_admin_transport(_send_admin)


def default_admin_stream_transport(method: str, url: str, headers: dict[str, str], timeout: float) -> AdminStream:
    request = urllib.request.Request(url, headers=headers, method=method)
    try:
        response = urllib.request.urlopen(request, timeout=timeout)
    except urllib.error.HTTPError as err:
        return AdminStream(err.code, {key.lower(): value for key, value in err.headers.items()}, err)
    except urllib.error.URLError as err:
        raise RetryableError(f"custd: admin request failed: {err}") from err
    return AdminStream(response.status, {key.lower(): value for key, value in response.headers.items()}, response)


class _KeepRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *_: object) -> None:
        return None


_NO_REDIRECT_OPENER = urllib.request.build_opener(_KeepRedirect)


def _send_without_redirect(
    method: str,
    url: str,
    payload: dict[str, Any] | bytes | None,
    headers: dict[str, str],
    timeout: float,
) -> TransportResult:
    """Send one request and return a redirect as the answer instead of following it.

    A credential in the headers then never reaches another address, and the redirect's own
    headers (such as Set-Cookie) stay readable.
    """
    data = payload if isinstance(payload, bytes) else None if payload is None else json.dumps(payload).encode("utf-8")
    request = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with _NO_REDIRECT_OPENER.open(request, timeout=timeout) as response:
            body = response.read().decode("utf-8")
            return {"status": response.status, "body": body, "headers": dict(response.headers.items())}
    except urllib.error.HTTPError as err:
        return {"status": err.code, "body": err.read().decode("utf-8"), "headers": dict(err.headers.items())}
    except urllib.error.URLError as err:
        raise RetryableError(f"custd: request failed: {err}") from err


no_redirect_transport = recording_admin_transport(_send_without_redirect)


def header(headers: object, name: str) -> str:
    """One header of an answer, whatever its case; "" when it is missing."""
    if not isinstance(headers, Mapping):
        return ""
    return next((str(value) for key, value in headers.items() if str(key).lower() == name.lower()), "")
