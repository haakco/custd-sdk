"""App hosting: the generated calls and the site-copy import file upload."""

from __future__ import annotations

import uuid

from ._wire import answer, decode, segment
from .app_hosting_calls import AppHostingCalls, AppHostingEnvironment, AppHostingSiteCopyImport
from .app_hosting_calls import AppHostingDeclaration as AppHostingDeclaration

__all__ = ["AppHostingClient"]


class AppHostingClient(AppHostingCalls):
    """Hosting for an app: its declaration, deployments, domains, storage, databases and temporary site copies."""

    def upload_site_copy_import_file(
        self,
        env: AppHostingEnvironment,
        site_copy_uuid: str,
        import_uuid: str,
        filename: str,
        data: bytes,
    ) -> AppHostingSiteCopyImport:
        """Upload one backup file for an open temporary site copy import."""
        if not filename or any(char in filename for char in '"\r\n'):
            raise ValueError("custd: import filename must be non-empty and contain no quotes or line breaks")
        boundary = uuid.uuid4().hex
        head = (
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="file"; filename="{filename}"\r\n'
            "Content-Type: application/octet-stream\r\n\r\n"
        ).encode()
        body = head + data + f"\r\n--{boundary}--\r\n".encode()
        path = (
            f"/api/v1/app-hosting/companies/{segment(env['companySlug'])}"
            f"/environments/{segment(env['projectEnvironmentUuid'])}"
            f"/site-copies/{segment(site_copy_uuid)}/imports/{segment(import_uuid)}/files"
        )
        result = self._api.exchange("POST", path, body, {"Content-Type": f"multipart/form-data; boundary={boundary}"})
        return decode(AppHostingSiteCopyImport, answer(int(result["status"]), result.get("body"), path))
