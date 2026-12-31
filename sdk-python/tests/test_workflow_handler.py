"""Every case of contract-fixtures/workflow-handler.json, which all SDKs share."""

import hashlib
import hmac
import json
import pathlib
import re
import time
import unittest
from typing import Any

from custd import (
    CUSTD_WORKFLOW_SIGNATURE_HEADER,
    CUSTD_WORKFLOW_SIGNATURE_PREVIOUS_HEADER,
    MemoryWorkflowResultStore,
    ReviewDecisionCall,
    WorkflowHandler,
    WorkflowProgress,
    WorkflowRefusal,
    WorkflowRequest,
    WorkflowStepAnswer,
    WorkflowStepCall,
    WorkflowStepRepeat,
)

FIXTURE: dict[str, Any] = json.loads(
    (pathlib.Path(__file__).resolve().parents[2] / "contract-fixtures" / "workflow-handler.json").read_text("utf-8")
)
SECRETS = {"current": FIXTURE["secret"], "previous": FIXTURE["previousSecret"]}


def sign(by: dict[str, Any] | None, body: str) -> str | None:
    if by is None:
        return None
    signed_at = int(time.time()) - by.get("ageSeconds", 0)
    message = f"{signed_at}.{by.get('body', body)}".encode()
    secret = SECRETS.get(by["secret"], by["secret"])
    return f"t={signed_at},v1={hmac.new(secret.encode(), message, hashlib.sha256).hexdigest()}"


def step_answer(step: dict[str, Any]) -> WorkflowStepAnswer:
    answer = step.get("answer", {})
    repeat = answer.get("repeat")
    if repeat is not None:
        position = "a" * step.get("positionTextLength", 0) or repeat.get("position")
        repeat = WorkflowStepRepeat(position=position, after_seconds=repeat.get("afterSeconds", 0))
    progress_data = dict(answer["progress"]) if "progress" in answer else None
    if step.get("progressMessageLength", 0):
        progress_data = progress_data or {"done": 0}
        progress_data["message"] = "a" * step["progressMessageLength"]
    return WorkflowStepAnswer(
        output="a" * step.get("outputTextLength", 0) or answer.get("output"),
        next=answer.get("next"),
        progress=WorkflowProgress(**progress_data) if progress_data is not None else None,
        repeat=repeat,
    )


class App(MemoryWorkflowResultStore):
    """The app behind the handler: its functions, its results and what it saw."""

    def __init__(self) -> None:
        super().__init__()
        self.call: dict[str, Any] = {}
        self.step_runs = 0
        self.decision_runs = 0
        self.received: WorkflowStepCall | ReviewDecisionCall | None = None
        self.errors: list[Exception] = []

    def find(self, repeat_key: str) -> str | None:
        if self.call.get("store") == "cannot_read":
            raise OSError("database is down")
        return super().find(repeat_key)

    def save(self, repeat_key: str, answer: str) -> None:
        if self.call.get("store") == "cannot_save":
            raise OSError("database is down")
        super().save(repeat_key, answer)

    def step(self, call: WorkflowStepCall) -> WorkflowStepAnswer:
        self.step_runs += 1
        self.received = call
        step = self.call.get("step", {})
        if "refuse" in step:
            raise WorkflowRefusal(step["refuse"])
        if "fail" in step:
            raise RuntimeError(step["fail"])
        return step_answer(step)

    def decision(self, call: ReviewDecisionCall) -> None:
        self.decision_runs += 1
        self.received = call
        if "decisionFails" in self.call:
            raise RuntimeError(self.call["decisionFails"])


class WorkflowHandlerTest(unittest.TestCase):
    def test_header_names(self) -> None:
        self.assertEqual(FIXTURE["headers"]["signature"], CUSTD_WORKFLOW_SIGNATURE_HEADER)
        self.assertEqual(FIXTURE["headers"]["previousSignature"], CUSTD_WORKFLOW_SIGNATURE_PREVIOUS_HEADER)

    def test_every_shared_case(self) -> None:
        for case in FIXTURE["cases"]:
            with self.subTest(case["name"]):
                app = App()
                handler = WorkflowHandler(
                    FIXTURE["secret"],
                    previous_secret=FIXTURE["previousSecret"] if case.get("previousSecret") else None,
                    results=app,
                    step=None if case.get("without") == "step" else app.step,
                    decision=None if case.get("without") == "decision" else app.decision,
                    on_error=app.errors.append,
                )
                for call in case["calls"]:
                    self.check_call(app, handler, call)

    def check_call(self, app: App, handler: WorkflowHandler, call: dict[str, Any]) -> None:
        app.call = call
        app.errors.clear()
        body = call.get("body", " " * call.get("bodyBytes", 0))
        response = handler.handle(
            WorkflowRequest(
                signature=sign(call.get("signature", {"secret": "current"}), body),
                previous_signature=sign(call.get("previousSignature"), body),
                body=body.encode(),
            )
        )
        expected = call["response"]
        self.assertEqual(
            (expected["status"], call["stepRuns"], call.get("decisionRuns", 0)),
            (response.status, app.step_runs, app.decision_runs),
        )
        answer = json.loads(response.body)
        if "body" in expected:
            self.assertEqual(expected["body"], answer)
        if "error" in expected:
            self.assertEqual(expected["error"], answer["error"])
            self.assertEqual(expected.get("message", answer["message"]), answer["message"])
        self.assertEqual(expected["status"] == 500, len(app.errors) == 1)
        if hidden := call.get("step", {}).get("fail") or call.get("decisionFails"):
            self.assertNotIn(hidden.encode(), response.body)
        if "received" in call:
            self.assertEqual(
                self.snake(call["received"]), {k: v for k, v in vars(app.received).items() if v is not None}
            )

    @staticmethod
    def snake(call: dict[str, Any]) -> dict[str, Any]:
        return {re.sub("([A-Z])", lambda m: "_" + m[1].lower(), name): value for name, value in call.items()}

    def test_needs_its_parts(self) -> None:
        app = App()
        with self.assertRaisesRegex(ValueError, "a step or a decision function"):
            WorkflowHandler("s")
        with self.assertRaisesRegex(ValueError, "result store"):
            WorkflowHandler("s", step=app.step)
        with self.assertRaisesRegex(ValueError, "signing secret"):
            WorkflowHandler("", results=app, step=app.step)

    def test_rejects_non_integer_progress_and_after_seconds_and_isolates_on_error(self) -> None:
        body = json.dumps(
            {
                "type": "step",
                "repeatKey": "run-1:1",
                "attempt": 1,
                "nextSteps": ["end"],
                "runUuid": "run-1",
                "workflowKey": "wf",
                "workflowVersion": 1,
                "stepKey": "s1",
                "input": {},
            }
        )
        req = WorkflowRequest(signature=sign({"secret": "current"}, body), body=body.encode())

        bad_answers: list[WorkflowStepAnswer] = [
            WorkflowStepAnswer(progress=WorkflowProgress(done=True)),  # type: ignore[arg-type]
            WorkflowStepAnswer(progress=WorkflowProgress(done=1.5)),  # type: ignore[arg-type]
            WorkflowStepAnswer(progress=WorkflowProgress(done=float("nan"))),  # type: ignore[arg-type]
            WorkflowStepAnswer(progress=WorkflowProgress(done=1, total=False)),  # type: ignore[arg-type]
            WorkflowStepAnswer(progress=WorkflowProgress(done=1, total=2.5)),  # type: ignore[arg-type]
            WorkflowStepAnswer(repeat=WorkflowStepRepeat(after_seconds=True)),  # type: ignore[arg-type]
            WorkflowStepAnswer(repeat=WorkflowStepRepeat(after_seconds=1.5)),  # type: ignore[arg-type]
            WorkflowStepAnswer(repeat=WorkflowStepRepeat(after_seconds=float("nan"))),  # type: ignore[arg-type]
        ]
        for bad in bad_answers:
            store = MemoryWorkflowResultStore()
            handler = WorkflowHandler(FIXTURE["secret"], results=store, step=lambda _call, ans=bad: ans)
            response = handler.handle(req)
            self.assertEqual(500, response.status)
            self.assertEqual("invalid_answer", json.loads(response.body)["error"])
            self.assertIsNone(store.find("run-1:1"))

        def failing_step(_call: WorkflowStepCall) -> WorkflowStepAnswer:
            raise RuntimeError("step exploded")

        def broken_logger(_error: Exception) -> None:
            raise RuntimeError("logger exploded")

        handler = WorkflowHandler(
            FIXTURE["secret"],
            results=MemoryWorkflowResultStore(),
            step=failing_step,
            on_error=broken_logger,
        )
        response = handler.handle(req)
        self.assertEqual(500, response.status)
        self.assertEqual("step_failed", json.loads(response.body)["error"])


if __name__ == "__main__":
    unittest.main()
