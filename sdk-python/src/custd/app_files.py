"""Multi-tenant private files, signed download grants, quotas, bulk import, and client S3 buckets."""

from __future__ import annotations

from collections.abc import Callable, Sequence
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from typing import Any, Literal, NotRequired, TypedDict, TypeVar, cast

from ._wire import decode as _wire_decode
from ._wire import exchange as _wire_exchange
from ._wire import query_string as _wire_query_string
from ._wire import request as _wire_request
from .client import AdminClient, AdminRequestOptions, problem_request_error, quote_path

BULK_IMPORT_LOOKUP_CHUNK_SIZE = 500
BULK_IMPORT_DEFAULT_CONCURRENCY = 4

REDACTED_VALUE = "[REDACTED]"


class FileRecord(TypedDict):
    """Metadata for one stored private organisation file."""

    fileId: str
    currentVersionId: str
    profile: str
    createdBySubject: str
    createdAt: str
    updatedAt: str
    companyId: str
    projectId: str
    environmentId: str
    organisationId: str
    originalFilename: str
    byteSize: int
    sha256Hex: str
    declaredContentType: str
    detectedContentType: str


class FileListResponse(TypedDict):
    """Paginated list of private organisation files."""

    files: list[FileRecord]
    total: int


class FileUsageRecord(TypedDict):
    """Current storage usage, active org quota, and package ceiling."""

    companyId: str
    environmentId: str
    organisationId: str
    usedBytes: int
    fileCount: int
    maxBytes: int
    maxFiles: int
    packageMaxBytes: int
    packageMaxFiles: int


class FileQuotaRequest(TypedDict):
    """Set an organisation's quota within package bounds."""

    maxBytes: int
    maxFiles: int


class CreateFileDownloadGrantRequest(TypedDict):
    """Request a short-lived signed download grant."""

    disposition: str
    ttlSeconds: int


class FileDownloadGrant(TypedDict):
    """Short-lived signed download grant returned by create_download_grant."""

    grantToken: str
    downloadUrl: str
    disposition: str
    expiresAt: str


class IdempotencyFileMatch(TypedDict):
    """One active file matched by an idempotency key lookup."""

    idempotencyKey: str
    file: FileRecord


class LookupIdempotencyKeysRequest(TypedDict):
    """Batch lookup request (at most 500 keys per call)."""

    keys: list[str]


class LookupIdempotencyKeysResponse(TypedDict):
    """Active files matching requested idempotency keys."""

    matches: list[IdempotencyFileMatch]


class BucketConnection(TypedDict):
    """S3 endpoint metadata for a client bucket (no secrets)."""

    endpoint: str
    bucket: str
    region: str
    pathStyle: bool


class BucketUsage(TypedDict):
    """Observed object count and byte usage for a client bucket."""

    observedBytes: int | None
    observedObjectCount: int | None
    observedAt: str | None
    stale: bool


class BucketVersioning(TypedDict):
    """Desired and applied versioning policy for a client bucket."""

    mode: str
    state: str
    noncurrentRetentionDays: NotRequired[int]
    appliedMode: NotRequired[str]
    appliedRetentionDays: NotRequired[int]
    appliedAt: NotRequired[str]
    error: NotRequired[str]


class CreateBucketRequest(TypedDict):
    """Create a client-facing S3 bucket inside a project environment."""

    name: str
    encryption: NotRequired[str]
    maximumBytes: NotRequired[int]
    versioning: NotRequired[str]
    noncurrentRetentionDays: NotRequired[int]


class BucketResponse(TypedDict):
    """Client-facing S3 bucket status and connection metadata."""

    bucketId: str
    companyId: str
    projectId: str
    environmentId: str
    name: str
    status: str
    encryption: str
    createdBySubject: str
    createdAt: str
    updatedAt: str
    accessKeyHint: NotRequired[str]
    bucketName: NotRequired[str]
    connection: NotRequired[BucketConnection]
    maximumBytes: NotRequired[int]
    statusMessage: NotRequired[str]
    usage: NotRequired[BucketUsage]
    versioning: NotRequired[BucketVersioning]


class BucketListResponse(TypedDict):
    """Client S3 buckets for one project environment."""

    buckets: list[BucketResponse]


class UpdateBucketVersioningRequest(TypedDict):
    """Change versioning mode and optional noncurrent retention days."""

    versioning: str
    noncurrentRetentionDays: NotRequired[int]


class BucketCredentialSummary(TypedDict):
    """Redacted summary of one bucket S3 access key."""

    uuid: str
    accessKeyHint: str
    state: str
    createdAt: str
    activatedAt: str | None
    revokedAt: str | None


class BucketCredentialListResponse(TypedDict):
    """Credentials issued for one client S3 bucket."""

    credentials: list[BucketCredentialSummary]


@dataclass(frozen=True)
class IssuedBucketCredential:
    """One-time S3 access key credential; secretAccessKey is redacted in repr()."""

    credentialId: str
    accessKeyId: str
    secretAccessKey: str = field(repr=False)
    accessKeyHint: str
    state: str
    createdAt: str
    connection: BucketConnection | None = None

    def __repr__(self) -> str:
        return (
            "IssuedBucketCredential("
            f"credentialId={self.credentialId!r}, "
            f"accessKeyId={self.accessKeyId!r}, "
            f"secretAccessKey={REDACTED_VALUE!r}, "
            f"accessKeyHint={self.accessKeyHint!r}, "
            f"state={self.state!r}, "
            f"createdAt={self.createdAt!r}, "
            f"connection={self.connection!r})"
        )

    @classmethod
    def from_payload(cls, payload: dict[str, Any]) -> IssuedBucketCredential:
        connection = payload.get("connection")
        return cls(
            credentialId=str(payload["credentialId"]),
            accessKeyId=str(payload["accessKeyId"]),
            secretAccessKey=str(payload["secretAccessKey"]),
            accessKeyHint=str(payload["accessKeyHint"]),
            state=str(payload["state"]),
            createdAt=str(payload["createdAt"]),
            connection=cast(BucketConnection, connection) if isinstance(connection, dict) else None,
        )


class BucketObjectVersion(TypedDict):
    """One object version or delete marker in a client S3 bucket."""

    key: str
    versionId: str
    isLatest: bool
    isDeleteMarker: bool
    size: int
    etag: NotRequired[str]
    lastModified: NotRequired[str]


class BucketObjectVersionPage(TypedDict):
    """One page of object versions from a client S3 bucket."""

    versions: list[BucketObjectVersion]
    truncated: bool
    nextKeyMarker: NotRequired[str]
    nextVersionIdMarker: NotRequired[str]


class RestoreBucketObjectRequest(TypedDict):
    """Restore a historical object version; confirm must be True."""

    key: str
    versionId: str
    confirm: bool


class BucketObjectRestoreResult(TypedDict):
    """Result of restoring a historical object version."""

    key: str
    sourceVersionId: str
    restoredAt: str
    etag: NotRequired[str]
    restoredVersionId: NotRequired[str]


BulkImportItemStatus = Literal["uploaded", "skipped", "failed"]


@dataclass(frozen=True)
class BulkImportItem:
    """One file queued for :meth:`FilesClient.bulk_import_files`."""

    idempotency_key: str
    data: bytes | Callable[[], bytes]
    filename: str | None = None
    profile: str | None = None
    declared_content_type: str | None = None
    content_sha256: str | None = None


@dataclass(frozen=True)
class BulkImportItemResult:
    """Outcome for one item in a bulk import batch."""

    idempotency_key: str
    status: BulkImportItemStatus
    file: FileRecord | None = None
    error: str | None = None


@dataclass(frozen=True)
class BulkImportResult:
    """Aggregate summary of :meth:`FilesClient.bulk_import_files`."""

    total: int
    uploaded: int
    skipped: int
    failed: int
    results: list[BulkImportItemResult]


class FilesClient:
    """Client for ``/api/v1/files/*`` private files and client-facing S3 buckets."""

    def __init__(self, admin: AdminClient) -> None:
        self._admin = admin

    def upload_file(
        self,
        org_id: str,
        data: bytes,
        *,
        profile: str | None = None,
        filename: str | None = None,
        declared_content_type: str | None = None,
        idempotency_key: str | None = None,
        content_sha256: str | None = None,
        options: AdminRequestOptions | None = None,
    ) -> FileRecord:
        """Upload raw bytes as a private organisation file."""
        path = f"/api/v1/files/organisations/{quote_path(_require_id(org_id, 'organisation id'))}/files"
        headers: dict[str, str] = {"Content-Type": "application/octet-stream"}
        if idempotency_key and idempotency_key.strip():
            headers["Idempotency-Key"] = idempotency_key.strip()
        if content_sha256 and content_sha256.strip():
            headers["X-Content-SHA256"] = content_sha256.strip()
        result = _wire_exchange(
            self._admin,
            "POST",
            path,
            query={"profile": profile, "filename": filename, "declaredContentType": declared_content_type},
            body=data,
            options=options,
            headers=headers,
        )
        return _decode_json_response(FileRecord, result, path)

    def replace_file_content(
        self,
        org_id: str,
        file_id: str,
        data: bytes,
        *,
        filename: str | None = None,
        declared_content_type: str | None = None,
        content_sha256: str | None = None,
        options: AdminRequestOptions | None = None,
    ) -> FileRecord:
        """Replace an existing private file's content bytes."""
        path = (
            f"/api/v1/files/organisations/{quote_path(_require_id(org_id, 'organisation id'))}"
            f"/files/{quote_path(_require_id(file_id, 'file id'))}/content"
        )
        headers: dict[str, str] = {"Content-Type": "application/octet-stream"}
        if content_sha256 and content_sha256.strip():
            headers["X-Content-SHA256"] = content_sha256.strip()
        result = _wire_exchange(
            self._admin,
            "PUT",
            path,
            query={"filename": filename, "declaredContentType": declared_content_type},
            body=data,
            options=options,
            headers=headers,
        )
        return _decode_json_response(FileRecord, result, path)

    def list_files(
        self,
        org_id: str,
        *,
        profile: str | None = None,
        limit: int | None = None,
        offset: int | None = None,
        options: AdminRequestOptions | None = None,
    ) -> FileListResponse:
        """List private files belonging to an organisation."""
        path = f"/api/v1/files/organisations/{quote_path(_require_id(org_id, 'organisation id'))}/files"
        return _wire_decode(
            FileListResponse,
            _wire_request(
                self._admin,
                "GET",
                path,
                query={"profile": profile, "limit": limit, "offset": offset},
                options=options,
            ),
        )

    def get_file(
        self,
        org_id: str,
        file_id: str,
        options: AdminRequestOptions | None = None,
    ) -> FileRecord:
        """Fetch metadata for one private file."""
        path = (
            f"/api/v1/files/organisations/{quote_path(_require_id(org_id, 'organisation id'))}"
            f"/files/{quote_path(_require_id(file_id, 'file id'))}"
        )
        return _wire_decode(FileRecord, _wire_request(self._admin, "GET", path, options=options))

    def create_download_grant(
        self,
        org_id: str,
        file_id: str,
        request: CreateFileDownloadGrantRequest,
        options: AdminRequestOptions | None = None,
    ) -> FileDownloadGrant:
        """Create a short-lived signed download grant for one file."""
        path = (
            f"/api/v1/files/organisations/{quote_path(_require_id(org_id, 'organisation id'))}"
            f"/files/{quote_path(_require_id(file_id, 'file id'))}/grants"
        )
        return _wire_decode(
            FileDownloadGrant,
            _wire_request(self._admin, "POST", path, body=dict(request), options=options),
        )

    def download_file(
        self,
        grant_token: str,
        *,
        organisation_id: str | None = None,
        environment_id: str | None = None,
    ) -> bytes:
        """Download file bytes with a signed grant token (sends no bearer token)."""
        path = f"/api/v1/files/downloads/{quote_path(_require_id(grant_token, 'grant token'))}"
        query = _wire_query_string({"organisationId": organisation_id, "environmentId": environment_id})
        url = self._admin._client.base_url + path + query
        result = self._admin._transport(
            "GET",
            url,
            None,
            {"Accept": "application/octet-stream"},
            self._admin._client.timeout,
        )
        return _decode_bytes_response(result, path)

    def delete_file(
        self,
        org_id: str,
        file_id: str,
        options: AdminRequestOptions | None = None,
    ) -> None:
        """Delete a private file from an organisation."""
        path = (
            f"/api/v1/files/organisations/{quote_path(_require_id(org_id, 'organisation id'))}"
            f"/files/{quote_path(_require_id(file_id, 'file id'))}"
        )
        _wire_request(self._admin, "DELETE", path, options=options)

    def get_file_usage(
        self,
        org_id: str,
        options: AdminRequestOptions | None = None,
    ) -> FileUsageRecord:
        """Read storage usage, active quota, and package limits for an organisation."""
        path = f"/api/v1/files/organisations/{quote_path(_require_id(org_id, 'organisation id'))}/usage"
        return _wire_decode(FileUsageRecord, _wire_request(self._admin, "GET", path, options=options))

    def set_file_quota(
        self,
        org_id: str,
        request: FileQuotaRequest,
        options: AdminRequestOptions | None = None,
    ) -> FileUsageRecord:
        """Set an organisation's storage quota within package bounds."""
        path = f"/api/v1/files/organisations/{quote_path(_require_id(org_id, 'organisation id'))}/quota"
        return _wire_decode(
            FileUsageRecord,
            _wire_request(self._admin, "PUT", path, body=dict(request), options=options),
        )

    def export_organisation_files(
        self,
        org_id: str,
        options: AdminRequestOptions | None = None,
    ) -> bytes:
        """Export an organisation's files as a deterministic tar.gz archive."""
        path = f"/api/v1/files/organisations/{quote_path(_require_id(org_id, 'organisation id'))}/export"
        result = _wire_exchange(
            self._admin,
            "GET",
            path,
            options=options,
            headers={"Accept": "application/gzip"},
        )
        return _decode_bytes_response(result, path)

    def lookup_idempotency_keys(
        self,
        org_id: str,
        keys: Sequence[str],
        options: AdminRequestOptions | None = None,
    ) -> LookupIdempotencyKeysResponse:
        """Look up active files matching up to 500 idempotency keys."""
        path = (
            f"/api/v1/files/organisations/{quote_path(_require_id(org_id, 'organisation id'))}/files/lookup-idempotency"
        )
        key_list = list(keys)
        if len(key_list) > BULK_IMPORT_LOOKUP_CHUNK_SIZE:
            raise ValueError(
                f"custd: lookup_idempotency_keys accepts at most {BULK_IMPORT_LOOKUP_CHUNK_SIZE} keys per call"
            )
        return _wire_decode(
            LookupIdempotencyKeysResponse,
            _wire_request(self._admin, "POST", path, body={"keys": key_list}, options=options),
        )

    def bulk_import_files(
        self,
        org_id: str,
        items: Sequence[BulkImportItem],
        *,
        concurrency: int = BULK_IMPORT_DEFAULT_CONCURRENCY,
        options: AdminRequestOptions | None = None,
    ) -> BulkImportResult:
        """Resumably upload files: chunk idempotency lookups at 500, skip existing, upload concurrently."""
        if isinstance(concurrency, bool) or concurrency < 1:
            raise ValueError("custd: bulk_import_files concurrency must be >= 1")
        _require_id(org_id, "organisation id")
        item_list = list(items)
        if not item_list:
            return BulkImportResult(total=0, uploaded=0, skipped=0, failed=0, results=[])

        for item in item_list:
            _require_id(item.idempotency_key, "bulk import idempotency key")

        unique_keys = list(dict.fromkeys(item.idempotency_key.strip() for item in item_list))
        existing: dict[str, FileRecord] = {}
        for start in range(0, len(unique_keys), BULK_IMPORT_LOOKUP_CHUNK_SIZE):
            chunk = unique_keys[start : start + BULK_IMPORT_LOOKUP_CHUNK_SIZE]
            resp = self.lookup_idempotency_keys(org_id, chunk, options=options)
            for match in resp["matches"]:
                existing[match["idempotencyKey"]] = match["file"]

        results: list[BulkImportItemResult | None] = [None] * len(item_list)
        to_upload: list[tuple[int, BulkImportItem]] = []
        for idx, item in enumerate(item_list):
            key = item.idempotency_key.strip()
            if key in existing:
                results[idx] = BulkImportItemResult(idempotency_key=key, status="skipped", file=existing[key])
            else:
                to_upload.append((idx, item))

        def upload_one(entry: tuple[int, BulkImportItem]) -> tuple[int, BulkImportItemResult]:
            idx, item = entry
            key = item.idempotency_key.strip()
            try:
                payload = item.data() if callable(item.data) else item.data
                record = self.upload_file(
                    org_id,
                    payload,
                    profile=item.profile,
                    filename=item.filename,
                    declared_content_type=item.declared_content_type,
                    idempotency_key=key,
                    content_sha256=item.content_sha256,
                    options=options,
                )
                return idx, BulkImportItemResult(idempotency_key=key, status="uploaded", file=record)
            except Exception as exc:  # noqa: BLE001 — per-item failure must not abort resumable batch
                return idx, BulkImportItemResult(idempotency_key=key, status="failed", error=str(exc))

        if to_upload:
            workers = min(concurrency, len(to_upload))
            if workers == 1:
                for entry in to_upload:
                    idx, outcome = upload_one(entry)
                    results[idx] = outcome
            else:
                with ThreadPoolExecutor(max_workers=workers) as pool:
                    for idx, outcome in pool.map(upload_one, to_upload):
                        results[idx] = outcome

        final = [outcome for outcome in results if outcome is not None]
        uploaded = sum(1 for r in final if r.status == "uploaded")
        skipped = sum(1 for r in final if r.status == "skipped")
        failed = sum(1 for r in final if r.status == "failed")
        return BulkImportResult(total=len(final), uploaded=uploaded, skipped=skipped, failed=failed, results=final)

    def create_bucket(
        self,
        env_id: str,
        request: CreateBucketRequest,
        options: AdminRequestOptions | None = None,
    ) -> BucketResponse:
        """Create a client-facing S3 bucket inside a project environment."""
        path = f"/api/v1/files/environments/{quote_path(_require_id(env_id, 'environment id'))}/buckets"
        return _wire_decode(
            BucketResponse,
            _wire_request(self._admin, "POST", path, body=dict(request), options=options),
        )

    def list_buckets(
        self,
        env_id: str,
        options: AdminRequestOptions | None = None,
    ) -> BucketListResponse:
        """List client-facing S3 buckets for a project environment."""
        path = f"/api/v1/files/environments/{quote_path(_require_id(env_id, 'environment id'))}/buckets"
        return _wire_decode(BucketListResponse, _wire_request(self._admin, "GET", path, options=options))

    def get_bucket(
        self,
        env_id: str,
        bucket_id: str,
        options: AdminRequestOptions | None = None,
    ) -> BucketResponse:
        """Get one client-facing S3 bucket."""
        path = _bucket_path(env_id, bucket_id)
        return _wire_decode(BucketResponse, _wire_request(self._admin, "GET", path, options=options))

    def delete_bucket(
        self,
        env_id: str,
        bucket_id: str,
        options: AdminRequestOptions | None = None,
    ) -> None:
        """Retire a client-facing S3 bucket."""
        _wire_request(self._admin, "DELETE", _bucket_path(env_id, bucket_id), options=options)

    def update_bucket_versioning(
        self,
        env_id: str,
        bucket_id: str,
        request: UpdateBucketVersioningRequest,
        options: AdminRequestOptions | None = None,
    ) -> BucketResponse:
        """Update versioning settings on a client-facing S3 bucket."""
        path = f"{_bucket_path(env_id, bucket_id)}/versioning"
        return _wire_decode(
            BucketResponse,
            _wire_request(self._admin, "PUT", path, body=dict(request), options=options),
        )

    def list_bucket_versions(
        self,
        env_id: str,
        bucket_id: str,
        *,
        prefix: str | None = None,
        key_marker: str | None = None,
        version_id_marker: str | None = None,
        limit: int | None = None,
        options: AdminRequestOptions | None = None,
    ) -> BucketObjectVersionPage:
        """List object versions in a client-facing S3 bucket."""
        path = f"{_bucket_path(env_id, bucket_id)}/versions"
        return _wire_decode(
            BucketObjectVersionPage,
            _wire_request(
                self._admin,
                "GET",
                path,
                query={
                    "prefix": prefix,
                    "keyMarker": key_marker,
                    "versionIdMarker": version_id_marker,
                    "limit": limit,
                },
                options=options,
            ),
        )

    def restore_bucket_object(
        self,
        env_id: str,
        bucket_id: str,
        request: RestoreBucketObjectRequest,
        options: AdminRequestOptions | None = None,
    ) -> BucketObjectRestoreResult:
        """Restore a historical object version inside a client-facing S3 bucket."""
        path = f"{_bucket_path(env_id, bucket_id)}/restore"
        return _wire_decode(
            BucketObjectRestoreResult,
            _wire_request(self._admin, "POST", path, body=dict(request), options=options),
        )

    def list_bucket_credentials(
        self,
        env_id: str,
        bucket_id: str,
        options: AdminRequestOptions | None = None,
    ) -> BucketCredentialListResponse:
        """List redacted credentials for a client-facing S3 bucket."""
        path = f"{_bucket_path(env_id, bucket_id)}/credentials"
        return _wire_decode(BucketCredentialListResponse, _wire_request(self._admin, "GET", path, options=options))

    def issue_bucket_credential(
        self,
        env_id: str,
        bucket_id: str,
        options: AdminRequestOptions | None = None,
    ) -> IssuedBucketCredential:
        """Issue one S3 access key credential; secretAccessKey is returned once and redacted in repr()."""
        path = f"{_bucket_path(env_id, bucket_id)}/credentials"
        raw = _wire_request(self._admin, "POST", path, options=options)
        if not isinstance(raw, dict):
            raise ValueError("custd: IssuedBucketCredential response must be a JSON object")
        return IssuedBucketCredential.from_payload(raw)

    def revoke_bucket_credential(
        self,
        env_id: str,
        bucket_id: str,
        credential_id: str,
        options: AdminRequestOptions | None = None,
    ) -> None:
        """Revoke an access key credential for a client-facing S3 bucket."""
        path = (
            f"{_bucket_path(env_id, bucket_id)}/credentials/"
            f"{quote_path(_require_id(credential_id, 'credential id'))}"
        )
        _wire_request(self._admin, "DELETE", path, options=options)


def _require_id(value: str, label: str) -> str:
    trimmed = value.strip()
    if not trimmed:
        raise ValueError(f"custd: files {label} is required")
    return trimmed


def _bucket_path(env_id: str, bucket_id: str) -> str:
    return (
        f"/api/v1/files/environments/{quote_path(_require_id(env_id, 'environment id'))}"
        f"/buckets/{quote_path(_require_id(bucket_id, 'bucket id'))}"
    )


_T = TypeVar("_T")


def _decode_json_response(dto: type[_T], result: dict[str, Any], path: str) -> _T:
    from ._wire import answer

    return _wire_decode(dto, answer(int(result["status"]), result.get("body"), path))


def _decode_bytes_response(result: dict[str, Any], path: str) -> bytes:
    status = int(result["status"])
    body = result.get("body")
    if status >= 400:
        raise problem_request_error(status, body, path)
    if isinstance(body, bytes):
        return body
    if isinstance(body, bytearray):
        return bytes(body)
    if isinstance(body, str):
        return body.encode("utf-8")
    return b""
