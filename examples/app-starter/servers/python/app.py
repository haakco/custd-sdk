"""The JSON API. Everything under /api/ needs a Custd sign-in."""

import json
import logging
import uuid
from collections.abc import Awaitable, Callable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any
from urllib.parse import unquote_to_bytes

from custd import (
    APP_USER_GATEWAY_PREFIX,
    ApplicationPrincipal,
    AppUserGateway,
    AppUserGatewayRequest,
    CustdClient,
)
from imports import create_gateway
from notify import send_email
from starlette.applications import Starlette
from starlette.concurrency import run_in_threadpool
from starlette.convertors import Convertor, register_url_convertor
from starlette.exceptions import HTTPException
from starlette.requests import ClientDisconnect, Request
from starlette.responses import JSONResponse, Response
from starlette.routing import Route
from store import Task, TaskStore
from visitor import show_visitor

MAX_JSON_BYTES = 1024 * 1024
MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024

log = logging.getLogger("app")


class TaskId(Convertor[str]):
    regex = "[A-Za-z0-9_-]+"

    def convert(self, value: str) -> str:
        return value

    def to_string(self, value: str) -> str:
        return value


register_url_convertor("task_id", TaskId())


class Refusal(HTTPException):
    """An error the web app should see, as {"error": code}. Its cause is only logged."""

    def __init__(self, status: int, code: str) -> None:
        super().__init__(status, code)


@dataclass(frozen=True)
class Call:
    """One request from a signed-in person."""

    request: Request
    principal: ApplicationPrincipal
    gateway: AppUserGateway
    body: bytes

    @property
    def org_id(self) -> str:
        return self.principal.organisation_id

    @property
    def task_id(self) -> str:
        return self.request.path_params["task_id"]

    def json(self) -> dict[str, Any]:
        try:
            body = json.loads(self.body)
        except ValueError:
            body = None
        if not isinstance(body, dict):
            raise Refusal(400, "invalid_json")
        return body


def create_sign_in(
    client: CustdClient, store: TaskStore
) -> Callable[[str], tuple[ApplicationPrincipal, AppUserGateway]]:
    """Check a token of the web app or, when the app has them, of its command line tool and desktop app."""
    verifiers = [client.app.verifier()]
    # Custd gives native apps their own audience.
    if native_audience := client.app.application_native_audience:
        verifiers.append(client.app.verifier(audience=native_audience))
    checks = [(verifier, create_gateway(client, verifier, store)) for verifier in verifiers]

    def sign_in(token: str) -> tuple[ApplicationPrincipal, AppUserGateway]:
        refused: Exception | None = None
        for verifier, gateway in checks:
            try:
                return verifier.verify(token), gateway
            except Exception as error:
                refused = error
        raise Refusal(401, "unauthorized") from refused

    return sign_in


def create_app(client: CustdClient, store: TaskStore) -> Starlette:
    api = TaskApi(client, store)
    sign_in = create_sign_in(client, store)

    def health(_request: Request) -> Response:
        return JSONResponse({"ok": True, "storage": store.storage_name})

    def custd_screens(call: Call) -> Response:
        path = call.request.scope["raw_path"].decode("ascii").removeprefix(APP_USER_GATEWAY_PREFIX)
        reply = call.gateway.handle(
            AppUserGatewayRequest(
                method=call.request.method,
                path=path,
                query=dict(call.request.query_params),
                body=call.body,
                bearer_token=bearer_token(call.request),
            )
        )
        return Response(reply.body, reply.status, reply.headers)

    def unknown(_call: Call) -> Response:
        raise Refusal(404, "not_found")

    def signed_in(
        run: Callable[[Call], Response], *, limit: int = 0, administrator: bool = False
    ) -> Callable[[Request], Awaitable[Response]]:
        async def endpoint(request: Request) -> Response:
            # Check the sign-in before anything else, so a stranger's body is never read.
            principal, gateway = await run_in_threadpool(sign_in, bearer_token(request))
            if administrator and "administrator" not in (principal.role, *principal.roles):
                raise Refusal(403, "administrator_required")
            body = await read_body(request, limit) if limit else b""
            return await run_in_threadpool(run, Call(request, principal, gateway, body))

        return endpoint

    task = "/api/tasks/{task_id:task_id}"
    json_body = MAX_JSON_BYTES
    every_method = ["GET", "POST", "PUT", "PATCH", "DELETE"]
    app = Starlette(
        routes=[
            Route("/healthz", health),
            # No sign-in: it answers each caller with that caller's own address.
            Route("/api/visitor", show_visitor, methods=["GET"]),
            Route("/api/me", signed_in(api.me), methods=["GET"]),
            Route("/api/tasks", signed_in(api.list), methods=["GET"]),
            Route("/api/tasks", signed_in(api.create, limit=json_body), methods=["POST"]),
            Route(task, signed_in(api.change, limit=json_body), methods=["PATCH"]),
            Route(task, signed_in(api.delete, administrator=True), methods=["DELETE"]),
            Route(f"{task}/complete", signed_in(api.toggle), methods=["POST"]),
            Route(f"{task}/attachment", signed_in(api.attach, limit=MAX_ATTACHMENT_BYTES), methods=["PUT"]),
            Route(f"{task}/attachment", signed_in(api.link_attachment), methods=["GET"]),
            Route(f"{task}/notify", signed_in(api.notify, limit=json_body, administrator=True), methods=["POST"]),
            Route(
                f"{APP_USER_GATEWAY_PREFIX}/{{path:path}}",
                signed_in(custd_screens, limit=MAX_ATTACHMENT_BYTES),
                methods=every_method,
            ),
            Route("/api/{path:path}", signed_in(unknown), methods=every_method),
        ],
        exception_handlers={HTTPException: refused, Exception: failed},
    )
    app.router.redirect_slashes = False
    return app


class TaskApi:
    def __init__(self, client: CustdClient, store: TaskStore) -> None:
        self._client = client
        self._store = store

    def me(self, call: Call) -> Response:
        person = call.principal
        return JSONResponse(
            {
                "subject": person.subject,
                "organisationId": person.organisation_id,
                "role": person.role,
                "roles": list(person.roles),
            }
        )

    def list(self, call: Call) -> Response:
        return JSONResponse({"tasks": [task.to_json() for task in self._store.list_tasks(call.org_id)]})

    def create(self, call: Call) -> Response:
        title, _ = read_changes(call.json())
        if title is None:
            raise Refusal(400, "title_required")
        now = datetime.now(UTC)
        task = Task(f"task-{uuid.uuid4()}", call.org_id, title, False, call.principal.subject, now, now)
        return task_reply(self._store.create(task), 201)

    def change(self, call: Call) -> Response:
        title, completed = read_changes(call.json())
        return task_reply(self._store.update(call.org_id, call.task_id, title, completed))

    def toggle(self, call: Call) -> Response:
        return task_reply(self._store.toggle_complete(call.org_id, call.task_id))

    def delete(self, call: Call) -> Response:
        if not self._store.delete(call.org_id, call.task_id):
            raise Refusal(404, "not_found")
        return Response(status_code=204)

    def attach(self, call: Call) -> Response:
        """Store the request body, whatever its type, as the task's one attachment."""
        self._find(call)
        filename = read_filename(call.request.headers.get("x-filename", ""))
        if not call.body:
            raise Refusal(400, "invalid_attachment")
        with custd_failure("upload_failed"):
            stored = self._client.app.files.upload_file(
                call.org_id,
                call.body,
                profile="document",
                filename=filename,
                declared_content_type=call.request.headers.get("content-type") or "application/octet-stream",
            )
        return task_reply(
            self._store.set_attachment(call.org_id, call.task_id, stored["fileId"], stored["originalFilename"])
        )

    def link_attachment(self, call: Call) -> Response:
        """Give the browser a short-lived link, so downloads never pass through this server."""
        file_id = self._find(call).attachment_file_id
        if not file_id:
            raise Refusal(404, "not_found")
        with custd_failure("grant_failed"):
            grant = self._client.app.files.create_download_grant(
                call.org_id, file_id, {"disposition": "attachment", "ttlSeconds": 300}
            )
        return JSONResponse({"downloadUrl": grant["downloadUrl"]})

    def notify(self, call: Call) -> Response:
        """Email a reminder. It is for administrators: the email goes to any address they type."""
        task = self._find(call)
        recipient = call.json().get("recipientEmail")
        if not isinstance(recipient, str) or not recipient.strip():
            raise Refusal(400, "recipient_email_required")
        title = short_title(task.title)
        with custd_failure("notify_failed"):
            sent = send_email(
                self._client,
                source_key=f"task-reminder:{task.id}:{uuid.uuid4()}",
                event_key="task.reminder",
                recipient=recipient.strip(),
                title=f"Reminder: {title}",
                body=f'The task "{title}" is waiting for you.',
            )
        return JSONResponse({"status": sent["status"], "notificationId": sent["notificationId"]}, 202)

    def _find(self, call: Call) -> Task:
        return found(self._store.get(call.org_id, call.task_id))


def short_title(title: str) -> str:
    """Leave room for "Reminder: " in the 255 bytes Custd allows for a title, and never split a character."""
    return title.encode()[:245].decode(errors="ignore")


def found(task: Task | None) -> Task:
    if task is None:
        raise Refusal(404, "not_found")
    return task


def task_reply(task: Task | None, status: int = 200) -> Response:
    return JSONResponse({"task": found(task).to_json()}, status)


def bearer_token(request: Request) -> str:
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    return token.strip() if scheme.lower() == "bearer" else ""


async def read_body(request: Request, limit: int) -> bytes:
    if int(request.headers.get("content-length", 0)) > limit:
        raise Refusal(413, "payload_too_large")
    body = bytearray()
    try:
        async for chunk in request.stream():
            body += chunk
            if len(body) > limit:
                raise Refusal(413, "payload_too_large")
    except ClientDisconnect as error:
        raise Refusal(400, "incomplete_body") from error
    return bytes(body)


def read_changes(body: dict[str, Any]) -> tuple[str | None, bool | None]:
    """Read {"title", "completed"}. Both may be left out."""
    title, completed = None, None
    if "title" in body:
        title = body["title"]
        if not isinstance(title, str) or not is_storable(title):
            raise Refusal(400, "invalid_title")
        title = title.strip()
        if not title:
            raise Refusal(400, "title_required")
    if "completed" in body:
        completed = body["completed"]
        if not isinstance(completed, bool):
            raise Refusal(400, "invalid_completed")
    return title, completed


def is_storable(text: str) -> bool:
    """JSON can hold a NUL and half a surrogate pair. PostgreSQL text cannot."""
    return "\0" not in text and not any("\ud800" <= letter <= "\udfff" for letter in text)


def read_filename(header: str) -> str:
    """Decode X-Filename. The web app percent-encodes it, because a header cannot carry every letter."""
    try:
        name = unquote_to_bytes(header).decode("utf-8").strip()
    except UnicodeDecodeError:
        raise Refusal(400, "invalid_filename") from None
    if any(ord(letter) < 32 or 127 <= ord(letter) < 160 for letter in name):
        raise Refusal(400, "invalid_filename")
    return name or "attachment.bin"


@contextmanager
def custd_failure(code: str) -> Iterator[None]:
    try:
        yield
    except Exception as error:
        raise Refusal(502, code) from error


async def refused(request: Request, error: Exception) -> Response:
    """Answer an expected error."""
    assert isinstance(error, HTTPException)
    if error.status_code >= 500:
        log.error("%s %s: %s", request.method, request.url.path, error.__cause__)
    if not isinstance(error, Refusal):  # Starlette's own: no such path or method.
        error = Refusal(404, "not_found")
    return JSONResponse({"error": error.detail}, error.status_code)


async def failed(request: Request, error: Exception) -> Response:
    """Answer an unexpected error. The server logs where it came from as well."""
    log.error("%s %s: %s", request.method, request.url.path, error)
    return JSONResponse({"error": "internal_error"}, 500)
