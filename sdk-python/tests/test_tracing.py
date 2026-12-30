"""Slow page and query tracing: the fixtures every SDK runs, and how the current trace is followed."""

from __future__ import annotations

import asyncio
import json
import pathlib
import sys
import threading
import unittest
from typing import Any
from unittest import mock

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd import (
    ErrorCaptureClient,
    TraceConfig,
    TraceDelivery,
    TraceIds,
    TraceOutcome,
    Tracer,
    current_trace_ids,
    record_trace_query,
    report_trace_error,
    trace_query,
)
from custd._trace_sender import TraceSender
from custd._trace_sql import query_text
from custd.tracing import is_health_path, use_trace

KEY = "site_tk_" + "a" * 48
START_NS = 1_798_621_200_000_000_000
MS = 1_000_000
FIXTURES = pathlib.Path(__file__).resolve().parents[2] / "contract-fixtures"


def fixture(name: str) -> dict[str, Any]:
    return json.loads((FIXTURES / f"trace-{name}.json").read_text(encoding="utf-8"))


def spans(body: bytes) -> list[dict[str, Any]]:
    return json.loads(body)["resourceSpans"][0]["scopeSpans"][0]["spans"]


def attributes(span: dict[str, Any]) -> dict[str, Any]:
    return {item["key"]: next(iter(item["value"].values())) for item in span["attributes"]}


class FakeRuntime:
    """A clock, chance and a server that the test sets."""

    def __init__(self) -> None:
        self.now_ns = START_NS
        self.random = 0.0
        self.answer: int | None = 202
        self.bodies: list[bytes] = []

    def tracer(self, sample: float = 0.01, slow_ms: int = 500) -> Tracer:
        config = TraceConfig(
            KEY, "api", sample=sample, slow_ms=slow_ms, clock=lambda: self.now_ns, random=lambda: self.random
        )
        return Tracer(config, transport=self.send)

    def send(self, method: str, url: str, payload: Any, headers: dict[str, str], timeout: float) -> dict[str, Any]:
        self.bodies.append(payload)
        if self.answer is None:
            raise OSError("no network")
        return {"status": self.answer}

    def roots(self, tracer: Tracer) -> list[dict[str, Any]]:
        """The request or job span of each trace that was sent."""
        assert tracer.flush(5)
        return [spans(body)[0] for body in self.bodies]


class TracingFixtureTest(unittest.TestCase):
    def setUp(self) -> None:
        self.runtime = FakeRuntime()

    def test_query_text_has_no_values(self) -> None:
        for case in fixture("sql")["cases"]:
            with self.subTest(case["name"]):
                self.assertEqual(case["expected"], query_text(case["system"], case["sql"].encode()))

    def test_settings(self) -> None:
        settings = fixture("settings")
        for name, variable, field in (
            ("sample", "CUSTD_TRACE_SAMPLE", "sample"),
            ("slowMs", "CUSTD_TRACE_SLOW_MS", "slow_ms"),
        ):
            for case in settings[name]:
                with self.subTest(variable, value=case["value"]):
                    env = {"CUSTD_TRACE_KEY": KEY} | ({} if case["value"] is None else {variable: case["value"]})
                    self.assertEqual(case["expected"], getattr(TraceConfig.from_env("api", env=env), field))
        for case in settings["keys"]:
            with self.subTest("key", value=case["value"]):
                env = {} if case["value"] is None else {"CUSTD_TRACE_KEY": case["value"]}
                is_malformed = bool(case["value"]) and not case["valid"]
                with mock.patch.dict("os.environ", env, clear=True), mock.patch("logging.Logger.warning") as warning:
                    self.assertEqual(case["valid"], Tracer.from_env("api").is_on)
                said = [call.args[0] % call.args[1:] for call in warning.call_args_list]
                self.assertEqual([settings["invalidWarning"]] if is_malformed else [], said)

    def test_which_traces_are_sent(self) -> None:
        for case in fixture("decisions")["cases"]:
            with self.subTest(case["name"]):
                runtime = FakeRuntime()
                runtime.random = case["random"]
                tracer = runtime.tracer(case["sample"], case["slowMs"])
                trace = tracer.start()
                assert trace is not None
                tracer.record_query(trace, "sqlite", "select 1", 1)
                runtime.now_ns += case["durationMs"] * MS
                if case["errorReported"]:
                    self.assertEqual(trace.ids, tracer.report_error(trace))
                is_job = case["kind"] == "job"
                has_failed = case["failed"] if is_job else case["statusCode"] >= 500
                delivery = tracer.finish(
                    trace,
                    TraceOutcome.job("SendInvoice", has_failed=has_failed)
                    if is_job
                    else TraceOutcome.request("GET", "/", case["statusCode"]),
                )
                self.assertEqual(case["expected"]["sent"], delivery is not None)
                if delivery is not None:
                    sent = spans(delivery.body)
                    self.assertEqual(has_failed, "status" in sent[0])
                    for span in sent:
                        self.assertEqual(case["expected"]["kept"], attributes(span).get("custd.trace.kept"))

    def test_one_process_keeps_a_bounded_number_of_traces_a_minute(self) -> None:
        tracer = self.runtime.tracer()
        for step in fixture("decisions")["keptPerMinute"]["steps"]:
            self.runtime.now_ns = START_NS + step["atMs"] * MS
            self.runtime.random = step["random"]
            sent = 0
            for _ in range(step["count"]):
                trace = tracer.start()
                assert trace is not None
                may_be_sent = tracer.report_error(trace) is not None
                is_sent = tracer.finish(trace, TraceOutcome.request("GET", "/", 500)) is not None
                self.assertEqual(may_be_sent, is_sent)
                sent += is_sent
            self.assertEqual(step["expectedSent"], sent, step)

    def test_the_longest_queries_stay(self) -> None:
        limit = fixture("span-limit")
        tracer = self.runtime.tracer()
        trace = tracer.start()
        assert trace is not None
        for index, duration_ms in enumerate(limit["queryDurationsMs"]):
            # The place of a query is in its name, which stays in the text.
            tracer.record_query(trace, "sqlite", f"select q{index}", duration_ms)
        delivery = tracer.finish(trace, TraceOutcome.request("GET", "/", 200))
        assert delivery is not None
        root, *queries = spans(delivery.body)
        self.assertEqual(limit["maxSpans"], 1 + len(queries))
        self.assertEqual(str(limit["expected"]["queryCount"]), attributes(root)["db.query.count"])
        self.assertEqual(limit["expected"]["queryDurationMs"], attributes(root)["db.duration_ms"])
        self.assertEqual(
            [f"select q{index}" for index in limit["expected"]["keptQueryIndexes"]],
            [attributes(query)["db.query.text"] for query in queries],
        )

    def test_health_checks_are_known_by_their_path(self) -> None:
        paths = fixture("health-paths")
        self.assertEqual([], [path for path in paths["skipped"] if not is_health_path(path)])
        self.assertEqual([], [path for path in paths["traced"] if is_health_path(path)])

    def test_the_callers_trace_goes_on(self) -> None:
        for case in fixture("parent")["cases"]:
            with self.subTest(case["name"]):
                expected = case["expected"]
                self.assertEqual(
                    expected and TraceIds(expected["traceId"], expected["parentSpanId"]),
                    TraceIds.from_traceparent(case["header"]),
                )

    def test_the_whole_request(self) -> None:
        for case in fixture("request")["cases"]:
            with self.subTest(case["name"]):
                self._check_request(case)

    def _check_request(self, case: dict[str, Any]) -> None:
        ids = list(case["newIds"])
        settings = case["config"]

        def new_id(size: int) -> str:
            self.assertEqual(size * 2, len(ids[0]))
            return ids.pop(0)

        config = TraceConfig(
            settings["key"],
            settings["serviceName"],
            base_url=settings["baseUrl"],
            environment=settings["environment"],
            release=settings["release"],
            commit=settings["commit"],
            sample=settings["sample"],
            slow_ms=settings["slowMs"],
            clock=lambda: self.runtime.now_ns,
            random=lambda: case["random"],
            new_id=new_id,
        )
        tracer = Tracer(config)
        self.runtime.now_ns = int(case["startTimeUnixNano"])
        trace = tracer.start(case["traceparent"])
        assert trace is not None
        for query in case["queries"]:
            self.runtime.now_ns = int(query["endTimeUnixNano"])
            duration_ns = self.runtime.now_ns - int(query["startTimeUnixNano"])
            tracer.record_query(trace, query["system"], query["sql"], duration_ns / MS)
        self.runtime.now_ns = int(case["endTimeUnixNano"])
        if job := case.get("job"):
            outcome = TraceOutcome.job(job["name"], has_failed=job["failed"], error_type=job["errorType"])
        else:
            request = case["request"]
            outcome = TraceOutcome.request(
                request["method"], request["route"], request["statusCode"], request["errorType"]
            )
        delivery = tracer.finish(trace, outcome)
        assert delivery is not None
        self.assertEqual([], ids)
        self.assertEqual(
            (case["expected"]["url"], case["expected"]["headers"]),
            (delivery.url, delivery.headers),
        )
        self.assertEqual(case["expected"]["body"], json.loads(delivery.body))
        for text in case["mustNotContain"]:
            self.assertNotIn(text, delivery.body.decode())

    def test_nothing_is_sent_for_a_while_after_a_failed_send(self) -> None:
        runtime = self.runtime
        sender = TraceSender(lambda: runtime.now_ns, runtime.send)
        for step in fixture("send-pause")["steps"]:
            runtime.now_ns = START_NS + step["atMs"] * MS
            runtime.answer = step["answer"]
            before = len(runtime.bodies)
            is_accepted = sender.deliver(TraceDelivery("https://custd.example.test/v1/traces", {}, b"{}"))
            self.assertEqual(step["expectedAttempted"], len(runtime.bodies) > before, step)
            self.assertEqual(step["expectedAttempted"] and step["answer"] == 202, is_accepted, step)


class TracingTest(unittest.TestCase):
    def setUp(self) -> None:
        self.runtime = FakeRuntime()

    def test_the_environment_gives_every_setting(self) -> None:
        env = {
            "CUSTD_TRACE_KEY": KEY,
            "CUSTD_TRACE_SAMPLE": "0.5",
            "CUSTD_TRACE_SLOW_MS": "250",
            "CUSTD_API_URL": "http://localhost:8120",
            "CUSTD_ENV": "staging",
        }
        config = TraceConfig.from_env("api", release="not a release", commit="not a commit", env=env)
        assert config is not None
        self.assertEqual(
            ("http://localhost:8120/v1/traces", 0.5, 250, "staging", None, None),
            (config.url, config.sample, config.slow_ms, config.environment, config.release, config.commit),
        )
        self.assertNotIn(KEY, repr(config))
        default = TraceConfig.from_env("api", env={"CUSTD_TRACE_KEY": KEY})
        assert default is not None
        self.assertEqual("https://custd.com/v1/traces", default.url)

    def test_the_key_is_sent_only_to_a_plain_origin_over_https(self) -> None:
        for base_url in (
            "http://custd.example.test",
            "https://",
            "https://user:secret@custd.example.test",
            "https://custd.example.test/path",
            "https://custd.example.test?query",
            "https://custd.example.test:port",
            "custd.example.test",
        ):
            with self.subTest(base_url), self.assertRaises(ValueError):
                TraceConfig(KEY, "api", base_url=base_url)

    def test_without_a_key_nothing_is_recorded(self) -> None:
        tracer = Tracer(None)
        with tracer.job("SendInvoice"):
            record_trace_query("sqlite", "select 1", 1)
            self.assertIsNone(current_trace_ids())
        self.assertFalse(tracer.is_on)
        self.assertTrue(tracer.flush())

    def test_a_clock_that_is_set_back_and_broken_text_still_give_a_valid_request(self) -> None:
        tracer = self.runtime.tracer(1)
        trace = tracer.start()
        assert trace is not None
        tracer.record_query(trace, "sqlite", b"select \xc3\x28", 1)
        tracer.record_query(trace, "sqlite", "select \ud800a", 1)
        self.runtime.now_ns -= 5_000 * MS
        delivery = tracer.finish(trace, TraceOutcome.request("GET", "/\ud800", 200))
        assert delivery is not None
        root, first, second = spans(delivery.body)
        self.assertEqual(root["startTimeUnixNano"], root["endTimeUnixNano"])
        self.assertEqual("select \ufffd(", attributes(first)["db.query.text"])
        self.assertEqual("select ?a", attributes(second)["db.query.text"])

    def test_a_job_is_a_trace_with_its_queries(self) -> None:
        tracer = self.runtime.tracer()
        with tracer.job("SendInvoice"), trace_query("mssql", "select 'secret'"):
            pass
        root, query = spans(self.runtime.bodies[0]) if tracer.flush(5) else ()
        self.assertEqual(("SendInvoice", 5), (root["name"], root["kind"]))
        self.assertEqual("1", attributes(root)["db.query.count"])
        self.assertEqual("microsoft.sql_server", query["name"])
        self.assertEqual("select ?", attributes(query)["db.query.text"])

    def test_a_job_that_raises_has_failed_and_a_normal_exit_has_not(self) -> None:
        for error, error_type in (
            (ValueError("secret"), "ValueError"),
            (json.JSONDecodeError("secret", "", 0), "json.decoder.JSONDecodeError"),
            (SystemExit(1), "SystemExit"),
            (SystemExit(0), None),
            (asyncio.CancelledError(), None),
        ):
            with self.subTest(repr(error)):
                runtime = FakeRuntime()
                tracer = runtime.tracer()
                with self.assertRaises(type(error)) as raised, tracer.job("SendInvoice"):
                    raise error
                self.assertIs(error, raised.exception)
                (root,) = runtime.roots(tracer)
                self.assertEqual(error_type, attributes(root).get("error.type"))
                self.assertEqual(error_type is not None, "status" in root)
                self.assertNotIn(b"secret", runtime.bodies[0])

    def test_a_job_that_asks_its_queue_to_try_again_has_not_failed(self) -> None:
        # Celery's own Retry is a subclass of its TaskPredicate.
        predicate = type("TaskPredicate", (Exception,), {"__module__": "celery.exceptions"})
        celery_retry = type("Retry", (predicate,), {"__module__": "celery.exceptions"})
        arq_retry = type("Retry", (RuntimeError,), {"__module__": "arq.worker"})
        own_retry = type("Retry", (Exception,), {"__module__": "shop.errors"})
        for kind, has_failed in ((celery_retry, False), (arq_retry, False), (own_retry, True)):
            with self.subTest(kind.__module__):
                runtime = FakeRuntime()
                tracer = runtime.tracer()
                with self.assertRaises(kind), tracer.job("SendInvoice"):
                    raise kind
                (root,) = runtime.roots(tracer)
                self.assertEqual(has_failed, "status" in root)
                self.assertEqual(has_failed, "error.type" in attributes(root))

    def test_a_decorated_function_is_a_job_each_time_and_keeps_its_answer(self) -> None:
        tracer = self.runtime.tracer()

        @tracer.job("add")
        def add(a: int, b: int) -> int:
            """Adds."""
            return a + b

        self.assertEqual((3, 7, "Adds."), (add(1, 2), add(3, b=4), add.__doc__))
        self.assertEqual(["add", "add"], [root["name"] for root in self.runtime.roots(tracer)])

    def test_coroutines_that_run_at_the_same_time_do_not_mix(self) -> None:
        tracer = self.runtime.tracer()

        @tracer.job("crawl")
        async def crawl(count: int) -> TraceIds | None:
            for _ in range(count):
                await asyncio.sleep(0)
                record_trace_query("sqlite", "select 1", 1)
            return current_trace_ids()

        async def crawl_all() -> list[TraceIds | None]:
            return await asyncio.gather(*(crawl(count) for count in range(1, 6)))

        ids = asyncio.run(crawl_all())
        counts = {root["traceId"]: attributes(root)["db.query.count"] for root in self.runtime.roots(tracer)}
        self.assertEqual([str(count) for count in range(1, 6)], [counts[place.trace_id] for place in ids if place])
        self.assertIsNone(current_trace_ids())

    def test_a_job_inside_another_is_a_part_of_it(self) -> None:
        tracer = self.runtime.tracer()
        with tracer.job("outer"):
            with tracer.job("inner"):
                record_trace_query("sqlite", "select 1", 1)
            self.assertIsNotNone(current_trace_ids())
        (root,) = self.runtime.roots(tracer)
        self.assertEqual(("outer", "1"), (root["name"], attributes(root)["db.query.count"]))

    def test_what_outlives_a_request_is_not_a_part_of_it(self) -> None:
        tracer = self.runtime.tracer()
        trace = tracer.start()
        assert trace is not None
        with use_trace(trace):
            tracer.end(trace, TraceOutcome.request("GET", "/", 200))
            self.assertIsNone(current_trace_ids())
            self.assertIsNone(report_trace_error(ValueError()))
            with tracer.job("background"):
                pass
        self.assertEqual(["GET /", "background"], [root["name"] for root in self.runtime.roots(tracer)])

    def test_a_captured_error_names_the_trace_it_happened_in(self) -> None:
        self.runtime.random = 0.5
        tracer = self.runtime.tracer()
        capture = _Capture()
        with tracer.job("SendInvoice"):
            capture.client.capture_exception(ValueError("handled"))
        root = self.runtime.roots(tracer)[0]
        self.assertEqual("error", attributes(root)["custd.trace.kept"])
        self.assertEqual({"trace_id": root["traceId"], "span_id": root["spanId"]}, capture.traces[0])

        # What catches an error reports it after the job has ended.
        try:
            with tracer.job("SendInvoice"):
                raise ValueError("unhandled")
        except ValueError as error:
            capture.client.capture_exception(error)
        self.assertEqual(self.runtime.roots(tracer)[1]["traceId"], capture.traces[1]["trace_id"])

        capture.client.capture_exception(ValueError("elsewhere"))
        self.assertIsNone(capture.traces[2])

    def test_given_ids_are_not_replaced(self) -> None:
        tracer = self.runtime.tracer()
        capture = _Capture()
        with tracer.job("SendInvoice"):
            capture.client.capture_exception(ValueError(), trace_id="b" * 32)
        self.assertEqual({"trace_id": "b" * 32}, capture.traces[0])

    def test_a_broken_tracer_never_reaches_the_application(self) -> None:
        def broken(*_: object) -> Any:
            raise RuntimeError("broken")

        for config in (
            TraceConfig(KEY, "api", clock=broken),
            TraceConfig(KEY, "api", new_id=broken),
            TraceConfig(KEY, "api", random=broken),
        ):
            with Tracer(config).job("SendInvoice"):
                record_trace_query("sqlite", "select 1", 1)
        tracer = Tracer(TraceConfig(KEY, "api", sample=1), transport=broken)
        with tracer.job("SendInvoice"):
            not_text: Any = None
            record_trace_query("sqlite", not_text, 1)
            record_trace_query("sqlite", "select 1", float("nan"))
        self.assertTrue(tracer.flush(5))

    def test_a_slow_server_costs_a_bounded_queue_and_no_time(self) -> None:
        release = threading.Event()
        sent = []

        def slow(*arguments: Any) -> dict[str, Any]:
            release.wait(10)
            sent.append(arguments)
            return {"status": 202}

        tracer = Tracer(TraceConfig(KEY, "api", sample=1), transport=slow)
        for _ in range(500):
            with tracer.job("SendInvoice"):
                pass
        self.assertFalse(tracer.flush(0.01))
        release.set()
        self.assertTrue(tracer.flush(10))
        self.assertLessEqual(len(sent), 129)


class _Capture:
    """An error capture client, and the trace that each error it sent names."""

    def __init__(self) -> None:
        self.traces: list[Any] = []
        self.client = ErrorCaptureClient(
            "http://localhost:8080", write_key="site_pk_" + "k" * 32, environment="test", transport=self._send
        )

    def _send(self, method: str, url: str, payload: Any, headers: dict[str, str], timeout: float) -> dict[str, Any]:
        self.traces.append(json.loads(payload.split(b"\n")[2]).get("contexts", {}).get("trace"))
        return {"status": 202}


if __name__ == "__main__":
    unittest.main()
