"""Answers the signed calls Custd makes to your app for its durable workflows and app reviews."""

from __future__ import annotations

import hashlib
import hmac
import json
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from typing import Any, Protocol, TypeVar

from .custd_signature import verify_custd_signature
from .review_calls import ReviewDecision

__all__ = [
    "MemoryWorkflowResultStore",
    "ReviewDecisionCall",
    "WorkflowHandler",
    "WorkflowProgress",
    "WorkflowRefusal",
    "WorkflowRequest",
    "WorkflowResponse",
    "WorkflowResultStore",
    "WorkflowStepAnswer",
    "WorkflowStepCall",
    "WorkflowStepRepeat",
]

_MAX_BODY_BYTES = 1024 * 1024
_MAX_OUTPUT_BYTES = 64 * 1024
_MAX_POSITION_BYTES = 4 * 1024
_MAX_ANSWER_BYTES = 96 * 1024
_MAX_AFTER_SECONDS = 24 * 60 * 60
_T = TypeVar("_T")


@dataclass(frozen=True)
class WorkflowStepCall:
    """One step of a run that Custd asks your app to do."""

    repeat_key: str
    """The same for every attempt at this step."""
    attempt: int
    next_steps: list[str]
    """The steps the answer may name as ``next``. ``end`` finishes the run."""
    run_uuid: str
    workflow_key: str
    workflow_version: int
    step_key: str
    reference: str | None
    """Your id for what the run is about, when the run was started with one."""
    input: Any
    """What the run was started with."""
    previous_output: Any
    """The output of the last finished call."""
    position: Any
    """What this step last asked to be repeated with."""


@dataclass(frozen=True)
class ReviewDecisionCall:
    """Tells your app about a decision on one of its reviews."""

    repeat_key: str
    """The same for every attempt to tell you about this decision."""
    attempt: int
    environment_uuid: str
    type_key: str
    fingerprint: str
    reference: str | None
    """What the decision was given on. ``None`` once that review is erased."""
    covers_matching: bool
    """True when it counts for everything with this type and fingerprint, whatever the reference."""
    decision: ReviewDecision
    """Never has ``webhook``. Ignore one whose ``number`` is lower than what you already have for this review."""


@dataclass(frozen=True)
class WorkflowProgress:
    """How far a step got. Leave ``total`` out while you do not know it."""

    done: int
    total: int | None = None
    message: str | None = None


@dataclass(frozen=True)
class WorkflowStepRepeat:
    """Asks for the same step again, for work done in batches or a result that is not ready."""

    position: Any = None
    """Any JSON up to 4 KB. The next call receives it. Without one, the position before it stays."""
    after_seconds: int = 0
    """Wait this long first, at most a day."""


@dataclass(frozen=True)
class WorkflowStepAnswer:
    """Says that a step is done, or with ``repeat`` that it must run again.

    ``WorkflowStepAnswer()`` finishes a step that has one next step.
    """

    output: Any = None
    """Any JSON up to 64 KB. The next step receives it as ``previous_output``."""
    next: str | None = None
    """One of the ``next_steps`` of the call. Required when there are several."""
    progress: WorkflowProgress | None = None
    repeat: WorkflowStepRepeat | None = None
    """Asks for this step again. Leave ``output`` and ``next`` out with it."""


class WorkflowRefusal(Exception):
    """Raise this from a step to stop the run at once.

    Custd shows the reason, at most 500 characters, on the run, which then needs attention. After any other error
    Custd tries the step again.
    """

    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason


class WorkflowResultStore(Protocol):
    """Remembers what a finished step answered, so a call that Custd repeats does no work twice.

    Keep it in your app's database, in one table with the repeat key as its primary key. A result is needed until its
    run is finished.
    """

    def find(self, repeat_key: str) -> str | None:
        """Return the saved answer, or ``None`` when there is none."""

    def save(self, repeat_key: str, answer: str) -> None:
        """Keep the answer, which is JSON text. When the key already has one, keep the first and do not raise."""


class MemoryWorkflowResultStore:
    """For tests only: it forgets every result when the process stops, and other servers of your app cannot see it."""

    def __init__(self) -> None:
        self._answers: dict[str, str] = {}

    def find(self, repeat_key: str) -> str | None:
        """Return the saved answer, or ``None`` when there is none."""
        return self._answers.get(repeat_key)

    def save(self, repeat_key: str, answer: str) -> None:
        """Keep the first answer for a key."""
        self._answers.setdefault(repeat_key, answer)


@dataclass(frozen=True)
class WorkflowRequest:
    """One call from Custd."""

    signature: str | None
    """The ``X-Custd-Workflow-Signature`` header exactly as received."""
    body: bytes
    """The raw request bytes, before any JSON parsing."""
    previous_signature: str | None = None
    """The ``X-Custd-Workflow-Signature-Previous`` header exactly as received."""


@dataclass(frozen=True)
class WorkflowResponse:
    """The answer to send. The body is JSON."""

    status: int
    body: bytes
    headers: Mapping[str, str] = field(
        default_factory=lambda: {"Content-Type": "application/json", "Cache-Control": "no-store"}
    )


class _CallError(Exception):
    """A failure Custd is told about. Its cause is only for the app."""

    def __init__(self, status: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message


def _invalid_request() -> _CallError:
    return _CallError(400, "invalid_request", "The request is not a workflow call.")


def _not_handled() -> _CallError:
    return _CallError(501, "not_handled", "The app does not take this kind of call.")


def _invalid_answer(message: str) -> _CallError:
    return _CallError(500, "invalid_answer", message)


class WorkflowHandler:
    """Answers the calls Custd makes to your app for its durable workflows and app reviews.

    It checks the signature, answers the test call that proves the address is yours, and answers a repeated call from
    the saved result.

    A step can still run twice when your app stops after the work and before the result is saved, or when an earlier
    attempt is still busy. Make the work itself safe to repeat, or use ``repeat_key`` as its idempotency key.

    ``secret`` is the environment's workflow signing secret. Set ``previous_secret`` only while you replace one.
    ``step`` does the work of one call within 30 seconds and needs ``results``; use ``workflow_key`` and ``step_key``
    to choose what to do. ``decision`` takes a decision about one of your app's reviews. The same one can come again,
    so make it safe to repeat; Custd tries again after an error. ``on_error`` hears why one of these failed. Custd is
    told only that it failed.
    """

    def __init__(
        self,
        secret: str,
        *,
        results: WorkflowResultStore | None = None,
        step: Callable[[WorkflowStepCall], WorkflowStepAnswer] | None = None,
        decision: Callable[[ReviewDecisionCall], None] | None = None,
        previous_secret: str | None = None,
        on_error: Callable[[Exception], None] | None = None,
    ) -> None:
        if not secret or (step is None and decision is None):
            raise ValueError("custd: a workflow handler needs the signing secret, and a step or a decision function")
        if step is not None and results is None:
            raise ValueError("custd: a workflow handler with a step needs a result store")
        self._secret = secret
        self._previous_secret = previous_secret
        self._results = results
        self._step = step
        self._decision = decision
        self._on_error = on_error

    def handle(self, request: WorkflowRequest) -> WorkflowResponse:
        """Answer one call. A failure is a response with ``{"error", "message"}``, never an exception."""
        try:
            return _respond(200, self._answer(request))
        except Exception as error:
            return self._fail(error)

    def _fail(self, error: Exception) -> WorkflowResponse:
        if isinstance(error, WorkflowRefusal):
            return _respond(422, _json({"reason": error.reason}))
        failure = error if isinstance(error, _CallError) else _CallError(500, "step_failed", "The step failed.")
        if failure.status == 500 and self._on_error is not None:
            try:
                self._on_error(error)
            except Exception:
                pass
        return _respond(failure.status, _json({"error": failure.code, "message": failure.message}))

    def _answer(self, request: WorkflowRequest) -> str:
        if len(request.body) > _MAX_BODY_BYTES:
            raise _CallError(413, "body_too_large", "The request is too large.")
        if not verify_custd_signature(
            self._secret,
            request.signature,
            request.body,
            previous_header=request.previous_signature,
            previous_secret=self._previous_secret,
        ):
            raise _CallError(401, "invalid_signature", "The signature is not valid.")
        call = _parse(request.body)
        kind = call.get("type")
        if kind == "test":
            return self._prove(call.get("challenge"))
        if not _is_text(call.get("repeatKey")):
            raise _invalid_request()
        if kind == "step" and _is_valid_step_call(call):
            return self._once(_step_call(call))
        if kind == "review_decision" and _is_valid_decision_call(call):
            return self._decide(_decision_call(call))
        raise _invalid_request()

    def _prove(self, challenge: object) -> str:
        if not isinstance(challenge, str) or not challenge:
            raise _invalid_request()
        proof = hmac.new(self._secret.encode("utf-8"), challenge.encode("utf-8"), hashlib.sha256)
        return _json({"proof": proof.hexdigest()})

    def _once(self, call: WorkflowStepCall) -> str:
        """Answer from the saved result, or run the step and save its answer first."""
        results, step = self._results, self._step
        if results is None or step is None:
            raise _not_handled()
        saved = _reach_store(lambda: results.find(call.repeat_key))
        if saved is not None:
            return saved
        answer = _encode_answer(step(call), call.next_steps)
        _reach_store(lambda: results.save(call.repeat_key, answer))
        return answer

    def _decide(self, call: ReviewDecisionCall) -> str:
        if self._decision is None:
            raise _not_handled()
        try:
            self._decision(call)
        except Exception as error:
            raise _CallError(500, "decision_failed", "The app did not take the decision.") from error
        return "{}"


def _respond(status: int, body: str) -> WorkflowResponse:
    return WorkflowResponse(status, body.encode("utf-8"))


def _reach_store(use: Callable[[], _T]) -> _T:
    try:
        return use()
    except Exception as error:
        raise _CallError(500, "result_store_failed", "The app could not reach its saved results.") from error


def _is_int(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _is_text(value: object) -> bool:
    return isinstance(value, str) and value != ""


def _is_optional_text(value: object) -> bool:
    return value is None or isinstance(value, str)


def _is_next_steps(value: object) -> bool:
    return isinstance(value, list) and value != [] and all(_is_text(step) for step in value)


def _is_valid_step_call(call: dict[str, Any]) -> bool:
    return (
        _is_int(call.get("attempt"))
        and _is_next_steps(call.get("nextSteps"))
        and _is_text(call.get("runUuid"))
        and _is_text(call.get("workflowKey"))
        and _is_int(call.get("workflowVersion"))
        and _is_text(call.get("stepKey"))
        and _is_optional_text(call.get("reference"))
    )


def _is_valid_decision_call(call: dict[str, Any]) -> bool:
    decision = call.get("decision")
    if (
        not _is_int(call.get("attempt"))
        or not _is_text(call.get("environmentUuid"))
        or not _is_text(call.get("typeKey"))
        or not _is_text(call.get("fingerprint"))
        or not isinstance(call.get("coversMatching"), bool)
        or not _is_optional_text(call.get("reference"))
        or not isinstance(decision, dict)
    ):
        return False
    decided_by = decision.get("decidedBy")
    if (
        not _is_text(decision.get("decisionUuid"))
        or not _is_int(decision.get("number"))
        or not _is_text(decision.get("answer"))
        or not _is_text(decision.get("decidedAt"))
        or not _is_text(decision.get("reviewUuid"))
        or not _is_optional_text(decision.get("reason"))
        or not isinstance(decided_by, dict)
    ):
        return False
    return (
        decided_by.get("kind") in ("person", "program")
        and _is_text(decided_by.get("id"))
        and _is_optional_text(decided_by.get("name"))
    )


def _json(value: object) -> str:
    return json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":"))


def _parse(body: bytes) -> dict[str, Any]:
    try:
        call = json.loads(body)
    except ValueError as error:
        raise _invalid_request() from error
    if not isinstance(call, dict):
        raise _invalid_request()
    return call


def _step_call(call: dict[str, Any]) -> WorkflowStepCall:
    return WorkflowStepCall(
        repeat_key=call["repeatKey"],
        attempt=call.get("attempt", 0),
        next_steps=call["nextSteps"],
        run_uuid=call.get("runUuid", ""),
        workflow_key=call.get("workflowKey", ""),
        workflow_version=call.get("workflowVersion", 0),
        step_key=call.get("stepKey", ""),
        reference=call.get("reference"),
        input=call.get("input"),
        previous_output=call.get("previousOutput"),
        position=call.get("position"),
    )


def _decision_call(call: dict[str, Any]) -> ReviewDecisionCall:
    return ReviewDecisionCall(
        repeat_key=call["repeatKey"],
        attempt=call.get("attempt", 0),
        environment_uuid=call.get("environmentUuid", ""),
        type_key=call.get("typeKey", ""),
        fingerprint=call.get("fingerprint", ""),
        reference=call.get("reference"),
        covers_matching=call.get("coversMatching", False),
        decision=call["decision"],
    )


def _encode_answer(answer: WorkflowStepAnswer, next_steps: list[str]) -> str:
    """Refuse an answer Custd would refuse: once saved, every retry would get it again."""
    progress = answer.progress
    if progress is not None:
        if not _is_int(progress.done) or (progress.total is not None and not _is_int(progress.total)):
            raise _invalid_answer("progress counts must be whole numbers")
        if progress.done < 0 or (progress.total is not None and progress.total < 0):
            raise _invalid_answer("progress counts cannot be negative")
    _check_size(answer.output, _MAX_OUTPUT_BYTES, "the output is larger than 64 KB; store the data and send its id")
    if answer.repeat is None and (answer.next not in next_steps if answer.next else len(next_steps) > 1):
        raise _invalid_answer(f"next must be one of: {', '.join(next_steps)}")
    body = {
        "output": answer.output,
        "next": answer.next or None,
        "progress": None if progress is None else _without_none(vars(progress)),
        "repeat": None if answer.repeat is None else _encode_repeat(answer, answer.repeat),
    }
    try:
        encoded = _json(_without_none(body))
    except (TypeError, ValueError, RecursionError) as error:
        raise _invalid_answer("the answer cannot be written as JSON") from error
    if len(encoded.encode("utf-8")) > _MAX_ANSWER_BYTES:
        raise _invalid_answer("the answer is larger than 96 KB")
    return encoded


def _encode_repeat(answer: WorkflowStepAnswer, repeat: WorkflowStepRepeat) -> dict[str, Any]:
    if answer.next or answer.output is not None:
        raise _invalid_answer("an answer with repeat has no next and no output")
    if not _is_int(repeat.after_seconds) or not 0 <= repeat.after_seconds <= _MAX_AFTER_SECONDS:
        raise _invalid_answer(f"afterSeconds must be 0 to {_MAX_AFTER_SECONDS}")
    _check_size(repeat.position, _MAX_POSITION_BYTES, "the position is larger than 4 KB")
    return _without_none({"position": repeat.position, "afterSeconds": repeat.after_seconds or None})


def _without_none(values: Mapping[str, Any]) -> dict[str, Any]:
    return {name: value for name, value in values.items() if value is not None}


def _check_size(value: object, max_bytes: int, too_large: str) -> None:
    try:
        encoded = _json(value).encode("utf-8")
    except (TypeError, ValueError, RecursionError) as error:
        raise _invalid_answer("the answer cannot be written as JSON") from error
    if len(encoded) > max_bytes:
        raise _invalid_answer(too_large)
