"""Gives signed-in app users the Custd screens of their own organisation, through your app's own server."""

from __future__ import annotations

import json
import re
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any, NotRequired, TypedDict, TypeVar

from .admin_auth_project_calls import (
    CreateCSVImportRequest,
    FieldRule,
    ImportDetail,
    OrgInvitationCreateRequest,
    OrgMemberRolesUpdateRequest,
    RowPatch,
    UpdateCSVMappingRequest,
)
from .app_client import AppClient
from .app_notifications import UpdatePreferencesRequest
from .application_token_verifier import (
    ApplicationPrincipal,
    ApplicationTokenKeysUnavailableError,
    ApplicationTokenRefusedError,
    ApplicationTokenVerifier,
)
from .errors import RequestError

__all__ = [
    "APP_USER_GATEWAY_PREFIX",
    "AppUserGateway",
    "AppUserGatewayImports",
    "AppUserGatewayRequest",
    "AppUserGatewayResponse",
    "AppUserImportField",
    "AppUserImportedRow",
]

APP_USER_GATEWAY_PREFIX = "/api/custd"
"""Where the Custd React components expect the gateway."""

_MAX_BODY_BYTES = 1024 * 1024
_MAX_IMPORT_BODY_BYTES = 10 * 1024 * 1024
_IMPORT_PREVIEW_ROWS = 100
_IMPORT_BATCH_ROWS = 500
_ADMINISTRATOR_ROLE = "administrator"
_DEFAULT_IMPORT_ROLES = (_ADMINISTRATOR_ROLE, "member")
_T = TypeVar("_T")
_IDENTIFIER = re.compile(r"[A-Za-z0-9_-]{1,128}")

_MESSAGES = {
    "unauthorized": "Sign in again to continue.",
    "sign_in_unavailable": "Sign-in could not be checked. Try again shortly.",
    "not_found": "Not found.",
    "body_too_large": "The request is too large.",
    "invalid_request": "The request is not valid.",
    "import_not_allowed": "Your role does not allow importing data.",
    "import_handler_failed": "The import was saved but the app could not finish it. Try again.",
    "conflict": "This was changed by someone else. Reload and try again.",
    "rate_limited": "Too many requests. Try again shortly.",
    "custd_unavailable": "This is unavailable right now. Try again shortly.",
    "organisation_not_found": "This organisation no longer exists.",
    "membership_not_found": "This person is no longer a member.",
    "invitation_not_found": "This invitation no longer exists.",
    "invitation_conflict": "This person is already a member or already invited.",
    "role_unknown": "This role does not exist.",
    "privilege_escalation_refused": "Your role does not allow this change.",
    "last_administrator_protected": "The last administrator cannot be changed or removed.",
    "import_not_found": "This import no longer exists.",
    "import_row_not_found": "This row no longer exists in the import.",
    "import_has_errors": "Fix or skip the rows with errors before importing.",
    "invalid_import_state": "This import can no longer be changed.",
    "invalid_csv_import": "This CSV file or its column mapping is not valid.",
}
_FALLBACK_CODES = {400: "invalid_request", 404: "not_found", 409: "conflict", 422: "invalid_request"}


class AppUserImportField(FieldRule):
    """One column people can import, checked by Custd. ``label`` is what the import screen shows."""

    label: NotRequired[str]


class AppUserImportedRow(TypedDict):
    """One valid row of a committed import. ``values`` is keyed by field name."""

    rowNumber: int
    values: dict[str, Any]


@dataclass(frozen=True, slots=True)
class AppUserGatewayImports:
    """Configures CSV imports.

    ``fields`` are the columns your app accepts; the browser cannot change them. ``roles`` may import (default
    administrator and member, unless ``permissions`` is set), and so may anyone with one of ``permissions``.

    ``on_committed(principal, import_id, rows)`` stores the valid rows of a committed import in your app, at most 500
    at a time. A retry repeats rows, so key what you store by ``import_id`` and ``rowNumber``.
    ``on_undone(principal, import_id)`` removes them again and may be repeated.
    """

    fields: Sequence[AppUserImportField] = ()
    roles: Sequence[str] | None = None
    permissions: Sequence[str] = ()
    on_committed: Callable[[ApplicationPrincipal, str, list[AppUserImportedRow]], None] | None = None
    on_undone: Callable[[ApplicationPrincipal, str], None] | None = None


@dataclass(frozen=True, slots=True)
class AppUserGatewayRequest:
    """One app-user request.

    ``path`` is the path after the prefix, still percent-encoded, for example ``/team/members``. ``bearer_token`` is
    the app user's access token without ``Bearer``.
    """

    method: str
    path: str
    query: Mapping[str, str] = field(default_factory=dict)
    body: bytes = b""
    bearer_token: str = field(default="", repr=False)


@dataclass(frozen=True, slots=True)
class AppUserGatewayResponse:
    """The answer to send. ``body`` is JSON, or empty with status 204."""

    status: int
    body: bytes
    headers: Mapping[str, str] = field(
        default_factory=lambda: {"Content-Type": "application/json", "Cache-Control": "no-store"}
    )


class _Refusal(Exception):
    def __init__(self, status: int, code: str) -> None:
        super().__init__(code)
        self.status = status
        self.code = code


@dataclass(frozen=True, slots=True)
class _Call:
    principal: ApplicationPrincipal
    id: str
    query: Mapping[str, str]
    body: dict[str, Any]


@dataclass(frozen=True, slots=True)
class _Route:
    method: str
    path: str
    """``*`` stands for one identifier."""
    run: Callable[[_Call], Any]
    status: int = 200
    imports: bool = False
    max_body_bytes: int = _MAX_BODY_BYTES


class AppUserGateway:
    """Organisations, team, inbox, notification preferences, plan and CSV imports for one app user.

    Mount it in your app server under ``APP_USER_GATEWAY_PREFIX``. The person, environment and organisation always
    come from the verified token, never from the request, and only its fixed routes exist.
    """

    def __init__(
        self,
        app: AppClient,
        *,
        verifier: ApplicationTokenVerifier | None = None,
        imports: AppUserGatewayImports | None = None,
    ) -> None:
        self._app = app
        self._verifier = verifier or app.verifier()
        self._imports = imports or AppUserGatewayImports()
        self._routes = (*self._team_routes(), *self._personal_routes(), *self._import_routes())

    def handle(self, request: AppUserGatewayRequest) -> AppUserGatewayResponse:
        """Answer one request. A refusal or failure is a response with ``error`` and ``message``."""
        try:
            route, identifier = self._match(request.method.upper(), request.path)
            principal = self._authenticate(request.bearer_token)
            if route.imports and not self._may_import(principal):
                raise _Refusal(403, "import_not_allowed")
            body = _parse_body(request.body, route.max_body_bytes)
            result = route.run(_Call(principal, identifier, request.query, body))
        except _Refusal as refusal:
            return _refused(refusal)
        except (RequestError, RuntimeError, OSError, ValueError) as error:
            return _refused(_refusal_for(error))
        return AppUserGatewayResponse(204, b"") if result is None else _respond(route.status, result)

    def _match(self, method: str, path: str) -> tuple[_Route, str]:
        segments = path.split("/")
        for route in self._routes:
            pattern = route.path.split("/")
            if route.method != method or len(pattern) != len(segments):
                continue
            pairs = list(zip(pattern, segments, strict=True))
            if all(_IDENTIFIER.fullmatch(value) if part == "*" else part == value for part, value in pairs):
                return route, next((value for part, value in pairs if part == "*"), "")
        raise _Refusal(404, "not_found")

    def _authenticate(self, token: str) -> ApplicationPrincipal:
        try:
            return self._verifier.verify(token)
        except ApplicationTokenRefusedError:
            raise _Refusal(401, "unauthorized") from None
        except ApplicationTokenKeysUnavailableError:
            raise _Refusal(503, "sign_in_unavailable") from None

    def _may_import(self, principal: ApplicationPrincipal) -> bool:
        roles = self._imports.roles
        if roles is None:
            roles = () if self._imports.permissions else _DEFAULT_IMPORT_ROLES
        return principal.has_any_permission(*self._imports.permissions) or any(
            _holds_role(principal, role) for role in roles
        )

    def _team_routes(self) -> tuple[_Route, ...]:
        teams = self._app.teams
        return (
            _Route("GET", "/organisations", self._organisations),
            _Route("GET", "/team/members", lambda call: teams.list_members(call.principal.organisation_id)),
            _Route("POST", "/team/invitations", self._invite, status=201),
            _Route("DELETE", "/team/invitations/*", self._revoke_invitation),
            _Route("PUT", "/team/members/*/roles", self._update_roles),
            _Route(
                "DELETE",
                "/team/members/*",
                lambda call: teams.remove_member(
                    call.principal.organisation_id, call.id, actor_subject=call.principal.subject
                ),
            ),
        )

    def _organisations(self, call: _Call) -> dict[str, Any]:
        organisations = self._app.teams.list_principal_organisations(call.principal.subject)
        return {**organisations, "currentOrganisationId": call.principal.organisation_id}

    def _invite(self, call: _Call) -> dict[str, Any]:
        request: OrgInvitationCreateRequest = {
            "email": _required(_field(call.body, "email", str)),
            "actorSubject": call.principal.subject,
        }
        role, roles = _role_fields(call.body)
        if role is not None:
            request["role"] = role
        if roles is not None:
            request["roles"] = roles
        created = self._app.teams.create_invitation(call.principal.organisation_id, request)
        # Custd emails the invitation. Its token would let the inviter accept as the invited person.
        return {"invitation": created["invitation"], "expiresAt": created["expiresAt"]}

    def _revoke_invitation(self, call: _Call) -> None:
        if not _holds_role(call.principal, _ADMINISTRATOR_ROLE):
            raise _Refusal(403, "privilege_escalation_refused")
        self._app.teams.revoke_invitation(call.principal.organisation_id, call.id)

    def _update_roles(self, call: _Call) -> Any:
        request: OrgMemberRolesUpdateRequest = {"actorSubject": call.principal.subject}
        role, roles = _role_fields(call.body)
        if role is not None:
            request["role"] = role
        if roles is not None:
            request["roles"] = roles
        return self._app.teams.update_member_roles(call.principal.organisation_id, call.id, request)

    def _personal_routes(self) -> tuple[_Route, ...]:
        inbox, entitlements = self._app.inbox, self._app.entitlements
        return (
            _Route(
                "GET",
                "/notifications/inbox",
                lambda call: inbox.list(
                    call.principal.subject,
                    organisation_id=call.principal.organisation_id,
                    unread_only=_boolean(call.query, "unreadOnly"),
                    limit=_number(call.query, "limit"),
                ),
            ),
            _Route(
                "POST", "/notifications/inbox/*/read", lambda call: inbox.mark_read(call.principal.subject, call.id)
            ),
            _Route(
                "POST",
                "/notifications/inbox/read-all",
                lambda call: inbox.mark_all_read(
                    call.principal.subject, organisation_id=call.principal.organisation_id
                ),
            ),
            _Route("GET", "/notifications/preferences", lambda call: inbox.get_preferences(call.principal.subject)),
            _Route(
                "PUT",
                "/notifications/preferences",
                lambda call: inbox.update_preferences(call.principal.subject, _preferences(call.body)),
            ),
            _Route("GET", "/billing/plan", lambda call: entitlements.get_org_plan(call.principal.organisation_id)),
            _Route("GET", "/billing/plans", lambda _call: entitlements.list_plans()),
        )

    def _import_routes(self) -> tuple[_Route, ...]:
        return (
            _Route(
                "POST",
                "/csv-imports",
                self._create_import,
                status=201,
                imports=True,
                max_body_bytes=_MAX_IMPORT_BODY_BYTES,
            ),
            _Route("GET", "/csv-imports/*", self._get_import, imports=True),
            _Route("PUT", "/csv-imports/*/mapping", self._map_import, imports=True),
            _Route("PATCH", "/csv-imports/*/rows", self._patch_import, imports=True),
            _Route("POST", "/csv-imports/*/commit", self._commit_import, imports=True),
            _Route("POST", "/csv-imports/*/undo", self._undo_import, imports=True),
        )

    def _import_schema(self) -> list[FieldRule]:
        rules: list[FieldRule] = []
        for item in self._imports.fields:
            rule: FieldRule = {"name": item["name"], "type": item["type"]}
            if "required" in item:
                rule["required"] = item["required"]
            rules.append(rule)
        return rules

    def _create_import(self, call: _Call) -> dict[str, Any]:
        request: CreateCSVImportRequest = {
            "filename": _required(_field(call.body, "filename", str)),
            "csvContent": _required(_field(call.body, "csvContent", str)),
            "previewLimit": _IMPORT_PREVIEW_ROWS,
        }
        mapping = _map_field(call.body, "mapping", str)
        if mapping is not None:
            request["mapping"] = mapping
        if self._imports.fields:
            request["schema"] = self._import_schema()
        return self._import_view(self._app.imports.create(call.principal.organisation_id, request))

    def _get_import(self, call: _Call) -> dict[str, Any]:
        limit = _number(call.query, "limit")
        return self._import_view(
            self._app.imports.get(
                call.principal.organisation_id,
                call.id,
                limit=_IMPORT_PREVIEW_ROWS if limit is None else limit,
                offset=_number(call.query, "offset"),
                only_errors=_boolean(call.query, "onlyErrors"),
            )
        )

    def _map_import(self, call: _Call) -> dict[str, Any]:
        request: UpdateCSVMappingRequest = {"mapping": _required(_map_field(call.body, "mapping", str))}
        if self._imports.fields:
            request["schema"] = self._import_schema()
        self._app.imports.update_mapping(call.principal.organisation_id, call.id, request)
        return self._read_import(call)

    def _patch_import(self, call: _Call) -> dict[str, Any]:
        rows = _row_patches(call.body.get("rows"))
        self._app.imports.patch_rows(call.principal.organisation_id, call.id, {"rows": rows})
        return self._read_import(call)

    def _read_import(self, call: _Call) -> dict[str, Any]:
        return self._import_view(
            self._app.imports.get(call.principal.organisation_id, call.id, limit=_IMPORT_PREVIEW_ROWS)
        )

    def _import_view(self, detail: ImportDetail) -> dict[str, Any]:
        """Add the app's labels and never leave a list null for the import screen."""
        labels = {item["name"]: item.get("label") for item in self._imports.fields}
        return {
            **detail,
            "headers": detail.get("headers") or [],
            "schema": [{**rule, "label": labels.get(rule["name"])} for rule in detail.get("schema") or []],
            "rows": [{**row, "errors": row.get("errors") or []} for row in detail.get("rows") or []],
        }

    def _commit_import(self, call: _Call) -> Any:
        skip_invalid = _field(call.body, "skipInvalid", bool) or False
        result: Any
        try:
            result = self._app.imports.commit(call.principal.organisation_id, call.id, {"skipInvalid": skip_invalid})
        except RequestError as error:
            detail = self._finished_import(call, error, "committed")
            result = {
                "importId": call.id,
                "status": detail["status"],
                "committedRows": detail["validRows"],
                "skippedRows": detail["errorRows"],
                "committedAt": detail.get("committedAt"),
            }
        self._hand_over_rows(call)
        return result

    def _undo_import(self, call: _Call) -> Any:
        result: Any
        try:
            result = self._app.imports.undo(call.principal.organisation_id, call.id)
        except RequestError as error:
            detail = self._finished_import(call, error, "undone")
            result = {
                "importId": call.id,
                "status": detail["status"],
                "undoneRows": detail["validRows"],
                "undoneAt": detail.get("undoneAt"),
            }
        if self._imports.on_undone is not None:
            _hand_over(self._imports.on_undone, call.principal, call.id)
        return result

    def _finished_import(self, call: _Call, error: RequestError, status: str) -> ImportDetail:
        """Return the import when Custd already moved it to ``status``, so a failed handover can be retried."""
        if error.code != "invalid_import_state":
            raise error
        detail = self._app.imports.get(call.principal.organisation_id, call.id, limit=1)
        if detail["status"] != status:
            raise error
        return detail

    def _hand_over_rows(self, call: _Call) -> None:
        on_committed = self._imports.on_committed
        if on_committed is None:
            return
        offset = 0
        while True:
            page = self._app.imports.get(
                call.principal.organisation_id, call.id, limit=_IMPORT_BATCH_ROWS, offset=offset or None
            )
            page_rows = page.get("rows") or []
            rows: list[AppUserImportedRow] = [
                {"rowNumber": row["rowNumber"], "values": row["mapped"]} for row in page_rows if row["valid"]
            ]
            if rows:
                _hand_over(on_committed, call.principal, call.id, rows)
            if len(page_rows) < _IMPORT_BATCH_ROWS:
                return
            offset += _IMPORT_BATCH_ROWS


def _hand_over(handler: Callable[..., None], *args: Any) -> None:
    try:
        handler(*args)
    except Exception as error:
        raise _Refusal(500, "import_handler_failed") from error


def _holds_role(principal: ApplicationPrincipal, role: str) -> bool:
    return principal.role == role or role in principal.roles


def _respond(status: int, value: Any) -> AppUserGatewayResponse:
    return AppUserGatewayResponse(status, json.dumps(value).encode("utf-8"))


def _refused(refusal: _Refusal) -> AppUserGatewayResponse:
    return _respond(refusal.status, {"error": refusal.code, "message": _MESSAGES[refusal.code]})


def _refusal_for(error: Exception) -> _Refusal:
    status = error.status if isinstance(error, RequestError) else None
    code = (error.code if isinstance(error, RequestError) else None) or ""
    if status == 403 and code == "privilege_escalation_refused":
        return _Refusal(403, code)
    if status == 429:
        return _Refusal(429, "rate_limited")
    if status in _FALLBACK_CODES:
        return _Refusal(status, code if code in _MESSAGES else _FALLBACK_CODES[status])
    # Any other refusal is about the server's credential, not about the person.
    return _Refusal(502, "custd_unavailable")


def _invalid() -> _Refusal:
    return _Refusal(400, "invalid_request")


def _parse_body(body: bytes, max_bytes: int) -> dict[str, Any]:
    if len(body) > max_bytes:
        raise _Refusal(413, "body_too_large")
    if not body:
        return {}
    try:
        return _object(json.loads(body))
    except (ValueError, RecursionError):
        raise _invalid() from None


def _object(value: object) -> dict[str, Any]:
    if not isinstance(value, dict):
        raise _invalid()
    return value


def _required(value: _T | None) -> _T:
    if value is None:
        raise _invalid()
    return value


def _field(body: Mapping[str, Any], name: str, kind: type[_T]) -> _T | None:
    value = body.get(name)
    if value is None:
        return None
    if not isinstance(value, kind):
        raise _invalid()
    return value


def _map_field(body: Mapping[str, Any], name: str, kind: type[_T]) -> dict[str, _T] | None:
    value = body.get(name)
    if value is None:
        return None
    if not all(isinstance(item, kind) for item in _object(value).values()):
        raise _invalid()
    return dict(value)


def _role_fields(body: Mapping[str, Any]) -> tuple[str | None, list[str] | None]:
    roles = _field(body, "roles", list)
    if roles is not None and not all(isinstance(role, str) for role in roles):
        raise _invalid()
    return _field(body, "role", str), roles


def _preferences(body: Mapping[str, Any]) -> UpdatePreferencesRequest:
    request: UpdatePreferencesRequest = {
        "quietHoursEnabled": _required(_field(body, "quietHoursEnabled", bool)),
        "timezone": _required(_field(body, "timezone", str)),
    }
    if (locale := _field(body, "locale", str)) is not None:
        request["locale"] = locale
    if (start := _field(body, "quietHoursStart", str)) is not None:
        request["quietHoursStart"] = start
    if (end := _field(body, "quietHoursEnd", str)) is not None:
        request["quietHoursEnd"] = end
    if (channels := _map_field(body, "channelPrefs", bool)) is not None:
        request["channelPrefs"] = channels
    return request


def _row_patches(value: object) -> list[RowPatch]:
    if not isinstance(value, list):
        raise _invalid()
    patches: list[RowPatch] = []
    for item in value:
        patch = _object(item)
        row_number = patch.get("rowNumber")
        if not isinstance(row_number, int) or isinstance(row_number, bool):
            raise _invalid()
        patches.append({"rowNumber": row_number, "values": _required(_map_field(patch, "values", str))})
    return patches


def _number(query: Mapping[str, str], name: str) -> int | None:
    value = query.get(name)
    if not value:
        return None
    if not re.fullmatch(r"[0-9]{1,9}", value):
        raise _invalid()
    return int(value)


def _boolean(query: Mapping[str, str], name: str) -> bool | None:
    value = query.get(name)
    if not value:
        return None
    if value not in ("true", "false"):
        raise _invalid()
    return value == "true"
