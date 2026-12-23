"""File uploads, downloads and the resumable bulk import; the other calls are generated."""

from __future__ import annotations

from collections.abc import Callable, Sequence
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from typing import TYPE_CHECKING, Literal

from ._wire import AdminRequestOptions, answer, answer_bytes, decode, query_string, segment
from .app_files_calls import FileRecord, FilesCalls

if TYPE_CHECKING:
    from .client import AdminClient

__all__ = [
    "BULK_IMPORT_DEFAULT_CONCURRENCY",
    "BULK_IMPORT_LOOKUP_CHUNK_SIZE",
    "BulkImportItem",
    "BulkImportItemResult",
    "BulkImportItemStatus",
    "BulkImportResult",
    "FilesClient",
]

BULK_IMPORT_LOOKUP_CHUNK_SIZE = 500
BULK_IMPORT_DEFAULT_CONCURRENCY = 4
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


class FilesClient(FilesCalls):
    """Private organisation files and client-facing S3 buckets."""

    def __init__(self, admin: AdminClient) -> None:
        super().__init__(admin)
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
        path = f"/api/v1/files/organisations/{segment(org_id)}/files"
        headers: dict[str, str] = {"Content-Type": "application/octet-stream"}
        if idempotency_key and idempotency_key.strip():
            headers["Idempotency-Key"] = idempotency_key.strip()
        if content_sha256 and content_sha256.strip():
            headers["X-Content-SHA256"] = content_sha256.strip()
        result = self._admin.exchange(
            "POST",
            path
            + query_string({"profile": profile, "filename": filename, "declaredContentType": declared_content_type}),
            data,
            headers,
            options,
        )
        return decode(FileRecord, answer(int(result["status"]), result.get("body"), path))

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
        path = f"/api/v1/files/organisations/{segment(org_id)}/files/{segment(file_id)}/content"
        headers: dict[str, str] = {"Content-Type": "application/octet-stream"}
        if content_sha256 and content_sha256.strip():
            headers["X-Content-SHA256"] = content_sha256.strip()
        result = self._admin.exchange(
            "PUT",
            path + query_string({"filename": filename, "declaredContentType": declared_content_type}),
            data,
            headers,
            options,
        )
        return decode(FileRecord, answer(int(result["status"]), result.get("body"), path))

    def download_file(
        self,
        grant_token: str,
        *,
        organisation_id: str | None = None,
        environment_id: str | None = None,
    ) -> bytes:
        """Download file bytes with a signed grant token (sends no bearer token)."""
        path = f"/api/v1/files/downloads/{segment(grant_token)}"
        query = query_string({"organisationId": organisation_id, "environmentId": environment_id})
        url = self._admin._client.base_url + path + query
        result = self._admin._transport(
            "GET",
            url,
            None,
            {"Accept": "application/octet-stream"},
            self._admin._client.timeout,
        )
        return answer_bytes(result, path)

    def export_organisation_files(
        self,
        org_id: str,
        options: AdminRequestOptions | None = None,
    ) -> bytes:
        """Export an organisation's files as a deterministic tar.gz archive."""
        path = f"/api/v1/files/organisations/{segment(org_id)}/export"
        result = self._admin.exchange("GET", path, headers={"Accept": "application/gzip"}, options=options)
        return answer_bytes(result, path)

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
        item_list = list(items)
        if not item_list:
            return BulkImportResult(total=0, uploaded=0, skipped=0, failed=0, results=[])

        for item in item_list:
            if not item.idempotency_key.strip():
                raise ValueError("custd: files bulk import idempotency key is required")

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
            # One failed item must not stop a batch that can be resumed.
            except Exception as exc:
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
