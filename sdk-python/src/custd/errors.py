"""What a refused or failed call raises."""

from __future__ import annotations

import json
from contextvars import ContextVar
from typing import TYPE_CHECKING, Any, cast

if TYPE_CHECKING:
    from .ingest_types import MachineAccessBlock

__all__ = [
    "MACHINE_ACCESS_BLOCKED_CODE",
    "MACHINE_ACCESS_UNAVAILABLE_CODE",
    "RequestError",
    "RetryableError",
    "ValidationError",
]

# The X-Request-Id of the last answer in this context, so the error built from it can carry it.
ANSWER_REQUEST_ID: ContextVar[str] = ContextVar("custd_answer_request_id", default="")


class ValidationError(ValueError):
    pass


class RetryableError(RuntimeError):
    pass


MACHINE_ACCESS_BLOCKED_CODE = "machine_access_blocked"
MACHINE_ACCESS_UNAVAILABLE_CODE = "machine_access_unavailable"


class RequestError(RuntimeError):
    """A refused or failed call.

    ``request_id`` is the identifier to quote in a support request: the answer's ``X-Request-Id``,
    else the flat envelope's ``requestId``, else the problem's ``traceId``. ``machine_access`` is set
    when a machine access setting refused the call (code ``machine_access_blocked``). ``used`` and
    ``limit`` are how many are in use and allowed when a counted limit refused it (code
    ``auth_domain_limit_reached``), else ``None``; zero is a real count.
    ``retry_at`` is the RFC 3339 time the same request is possible again, on a refusal that ends by itself
    (code ``auth_domain_set_up_too_often``), else ``None``.
    ``nothing_changed`` is true when the refused call certainly changed nothing. A 5xx without it is unclear.
    """

    def __init__(
        self,
        message: str,
        *,
        status: int | None = None,
        code: str | None = None,
        safe_next_action: str | None = None,
        reason: str | None = None,
        retryability: str = "none",
        next_action: dict[str, Any] | None = None,
        trace_id: str | None = None,
        request_id: str | None = None,
        machine_access: MachineAccessBlock | None = None,
        used: int | None = None,
        limit: int | None = None,
        retry_at: str | None = None,
        nothing_changed: bool = False,
    ) -> None:
        super().__init__(message)
        self.status = status
        self.code = code
        self.safe_next_action = safe_next_action
        self.reason = reason
        self.retryability = retryability
        self.next_action = next_action
        self.trace_id = trace_id
        self.request_id = request_id
        self.machine_access = machine_access
        self.used = used
        self.limit = limit
        self.retry_at = retry_at
        self.nothing_changed = nothing_changed

    @property
    def unavailable(self) -> bool:
        return self.status is None or self.status == 429 or self.status >= 500


def _decoded_error_body(body: object) -> dict[str, Any]:
    decoded: object = body
    if isinstance(body, bytes):
        body = body.decode("utf-8", errors="replace")
    if isinstance(body, str):
        try:
            decoded = json.loads(body)
        except json.JSONDecodeError:
            decoded = None
    return decoded if isinstance(decoded, dict) else {}


def _text(payload: dict[str, Any], key: str) -> str | None:
    value = payload.get(key)
    return value if isinstance(value, str) and value else None


def _count(payload: dict[str, Any], key: str) -> int | None:
    value = payload.get(key)
    return value if isinstance(value, int) and not isinstance(value, bool) else None


def _machine_access_block(payload: dict[str, Any]) -> MachineAccessBlock | None:
    block = payload.get("machineAccess")
    if not isinstance(block, dict):
        return None
    keys = ("area", "blockedBy", "companySlug", "clientId")
    return cast("MachineAccessBlock", {key: str(block.get(key) or "") for key in keys})


def _problem_retryability(payload: dict[str, Any], status: int) -> str:
    retryability = payload.get("retryability")
    if isinstance(retryability, str) and retryability in ("none", "bounded"):
        return retryability
    return "bounded" if status == 429 or status >= 500 else "none"


def _problem_error(message: str, status: int, payload: dict[str, Any]) -> RequestError:
    next_action = payload.get("nextAction")
    return RequestError(
        message,
        status=status,
        code=_text(payload, "code"),
        retryability=_problem_retryability(payload, status),
        next_action=next_action if isinstance(next_action, dict) else None,
        trace_id=_text(payload, "traceId"),
        request_id=_refusal_request_id(payload),
        machine_access=_machine_access_block(payload),
        used=_count(payload, "used"),
        limit=_count(payload, "limit"),
        retry_at=_text(payload, "retryAt"),
        nothing_changed=payload.get("nothingChanged") is True,
    )


def _refusal_request_id(payload: dict[str, Any]) -> str | None:
    """The ID to quote: the answer's X-Request-Id, else the flat envelope's requestId, else the traceId."""
    return ANSWER_REQUEST_ID.get() or _text(payload, "requestId") or _text(payload, "traceId")


def ingest_request_error(status: int, body: object) -> RequestError:
    """Translate an ingest refusal, keeping the problem's code, trace ID and machine access block."""
    return _problem_error(problem_error_message(status, body), status, _decoded_error_body(body))


def problem_error_message(status: int, body: Any) -> str:
    """Render an HTTP error from an RFC 9457 problem+json body.

    Falls back to a status-only message when the body is absent or is not a
    problem document (e.g. a plain-text upstream error).
    """
    problem = parse_problem(body)
    if problem is None:
        return f"custd: request failed with status {status}"
    title = str(problem.get("title") or "request failed")
    detail = problem.get("detail")
    suffix = f": {detail}" if detail else ""
    return f"custd: {title} (status {status}){suffix}"


def parse_problem(body: Any) -> dict[str, Any] | None:
    if not (isinstance(body, str) and body):
        return None
    try:
        decoded = json.loads(body)
    except json.JSONDecodeError:
        return None
    if isinstance(decoded, dict) and ("title" in decoded or "type" in decoded):
        return decoded
    return None


def problem_request_error(status: int, body: object, operation: str) -> RequestError:
    """Translate a refusal: an RFC 9457 problem, or the flat ``{error, code, safe_next_action}`` envelope."""
    payload = _decoded_error_body(body)
    reason = _text(payload, "error")
    detail = reason or _text(payload, "detail") or f"{operation} request failed with status {status}"
    refusal = _problem_error(f"custd: {detail}", status, payload)
    refusal.reason = reason
    refusal.safe_next_action = _text(payload, "safe_next_action")
    return refusal
