"""Write-only project environment secrets and consumer bindings."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, NotRequired, TypedDict

from ._wire import decode as _wire_decode
from ._wire import request as _wire_request
from .client import AdminClient, AdminRequestOptions, quote_path

REDACTED_VALUE = "[REDACTED]"


@dataclass(frozen=True)
class PutProjectSecretRequest:
    """Create or rotate a write-only secret; value is redacted in repr()."""

    purpose: str
    value: str = field(repr=False)
    companyId: str | None = None
    createdBySubject: str | None = None

    def __repr__(self) -> str:
        return (
            "PutProjectSecretRequest("
            f"purpose={self.purpose!r}, "
            f"value={REDACTED_VALUE!r}, "
            f"companyId={self.companyId!r}, "
            f"createdBySubject={self.createdBySubject!r})"
        )

    def to_payload(self) -> dict[str, Any]:
        payload: dict[str, Any] = {"purpose": self.purpose, "value": self.value}
        if self.companyId is not None:
            payload["companyId"] = self.companyId
        if self.createdBySubject is not None:
            payload["createdBySubject"] = self.createdBySubject
        return payload


class ProjectSecretBinding(TypedDict):
    """Consumer service binding allowing scoped secret resolution."""

    bindingId: str
    secretId: str
    companyId: str
    projectId: str
    environmentId: str
    consumerService: str
    scopeRef: str
    createdAt: str


class ProjectSecretMetadata(TypedDict):
    """Redacted metadata for a stored project secret (never contains plaintext)."""

    secretId: str
    name: str
    purpose: str
    createdAt: str
    updatedAt: str
    bindings: list[ProjectSecretBinding]
    companyId: str
    projectId: str
    environmentId: str
    byteSize: NotRequired[int]
    currentVersionId: NotRequired[str]
    currentVersionNumber: NotRequired[int]
    keyId: NotRequired[str]


class ProjectSecretListResponse(TypedDict):
    """Redacted project secrets belonging to an environment."""

    secrets: list[ProjectSecretMetadata]


class DeleteProjectSecretResponse(TypedDict):
    """Deletion summary after erasing a project secret and its encrypted objects."""

    deleted: bool
    secretId: str
    deletedObjects: int


class CreateProjectSecretBindingRequest(TypedDict):
    """Bind a consumer service and scope reference to a secret."""

    consumerService: str
    scopeRef: str
    companyId: NotRequired[str]


class RevokeProjectSecretBindingResponse(TypedDict):
    """Result of revoking one secret consumer binding."""

    revoked: bool
    bindingId: str


class ProjectSecretsClient:
    """Client for ``/api/v1/project-secrets/*`` write-only secrets and consumer bindings."""

    def __init__(self, admin: AdminClient) -> None:
        self._admin = admin

    def put_project_secret(
        self,
        project_id: str,
        env_id: str,
        name: str,
        request: PutProjectSecretRequest,
        *,
        company_id: str | None = None,
        options: AdminRequestOptions | None = None,
    ) -> ProjectSecretMetadata:
        """Create or rotate a write-only project secret."""
        path = f"{_secrets_path(project_id, env_id)}/{quote_path(_require_id(name, 'secret name'))}"
        return _wire_decode(
            ProjectSecretMetadata,
            _wire_request(
                self._admin,
                "PUT",
                path,
                query={"companyId": company_id},
                body=request.to_payload(),
                options=options,
            ),
        )

    def list_project_secrets(
        self,
        project_id: str,
        env_id: str,
        *,
        company_id: str | None = None,
        options: AdminRequestOptions | None = None,
    ) -> ProjectSecretListResponse:
        """List redacted metadata for all secrets in a project environment."""
        path = _secrets_path(project_id, env_id)
        return _wire_decode(
            ProjectSecretListResponse,
            _wire_request(self._admin, "GET", path, query={"companyId": company_id}, options=options),
        )

    def delete_project_secret(
        self,
        project_id: str,
        env_id: str,
        secret_id: str,
        *,
        company_id: str | None = None,
        options: AdminRequestOptions | None = None,
    ) -> DeleteProjectSecretResponse:
        """Delete a project secret and erase its encrypted objects."""
        path = f"{_secrets_path(project_id, env_id)}/{quote_path(_require_id(secret_id, 'secret id'))}"
        return _wire_decode(
            DeleteProjectSecretResponse,
            _wire_request(self._admin, "DELETE", path, query={"companyId": company_id}, options=options),
        )

    def create_project_secret_binding(
        self,
        project_id: str,
        env_id: str,
        secret_id: str,
        request: CreateProjectSecretBindingRequest,
        *,
        company_id: str | None = None,
        options: AdminRequestOptions | None = None,
    ) -> ProjectSecretBinding:
        """Bind a consumer service and scope reference to a project secret."""
        path = f"{_secrets_path(project_id, env_id)}/{quote_path(_require_id(secret_id, 'secret id'))}/bindings"
        return _wire_decode(
            ProjectSecretBinding,
            _wire_request(
                self._admin,
                "POST",
                path,
                query={"companyId": company_id},
                body=dict(request),
                options=options,
            ),
        )

    def revoke_project_secret_binding(
        self,
        project_id: str,
        env_id: str,
        secret_id: str,
        binding_id: str,
        *,
        company_id: str | None = None,
        options: AdminRequestOptions | None = None,
    ) -> RevokeProjectSecretBindingResponse:
        """Revoke a secret consumer binding."""
        path = (
            f"{_secrets_path(project_id, env_id)}/{quote_path(_require_id(secret_id, 'secret id'))}"
            f"/bindings/{quote_path(_require_id(binding_id, 'binding id'))}"
        )
        return _wire_decode(
            RevokeProjectSecretBindingResponse,
            _wire_request(self._admin, "DELETE", path, query={"companyId": company_id}, options=options),
        )


def _require_id(value: str, label: str) -> str:
    trimmed = value.strip()
    if not trimmed:
        raise ValueError(f"custd: project secrets {label} is required")
    return trimmed


def _secrets_path(project_id: str, env_id: str) -> str:
    return (
        f"/api/v1/project-secrets/projects/{quote_path(_require_id(project_id, 'project id'))}"
        f"/environments/{quote_path(_require_id(env_id, 'environment id'))}/secrets"
    )
