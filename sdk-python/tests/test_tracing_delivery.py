"""Sends traces with the SDK's own transport to a server on this machine, from forked and from ending processes."""

from __future__ import annotations

import http.server
import json
import os
import pathlib
import socket
import subprocess
import sys
import threading
import time
import unittest
from typing import Any

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd import TraceConfig, TraceDelivery, Tracer
from custd._trace_sender import TraceSender

SOURCE = sys.path[0]
KEY = "site_tk_" + "a" * 48


class StubServer:
    """Records each request and gives one answer."""

    def __init__(self, status: int = 202, delay: float = 0) -> None:
        self.requests: list[dict[str, Any]] = []
        stub = self

        class Handler(http.server.BaseHTTPRequestHandler):
            def do_POST(self) -> None:
                body = self.rfile.read(int(self.headers["Content-Length"]))
                stub.requests.append({"path": self.path, "headers": dict(self.headers.items()), "body": body})
                time.sleep(delay)
                self.send_response(status)
                self.send_header("Location", "/elsewhere")
                self.send_header("Content-Length", "0")
                self.end_headers()

            def log_message(self, *_: object) -> None:
                pass

        self.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.server.server_port}"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def __enter__(self) -> StubServer:
        return self

    def __exit__(self, *_: object) -> None:
        self.server.shutdown()
        self.server.server_close()

    def names(self) -> list[str]:
        spans = [json.loads(request["body"])["resourceSpans"][0]["scopeSpans"][0]["spans"] for request in self.requests]
        return sorted(span[0]["name"] for span in spans)


def deliver(url: str) -> bool:
    return TraceSender(time.time_ns, None).deliver(TraceDelivery(url + "/v1/traces", {"Authorization": "x"}, b"{}"))


class TracingDeliveryTest(unittest.TestCase):
    def test_a_trace_is_posted_in_the_background(self) -> None:
        with StubServer() as stub:
            tracer = Tracer(TraceConfig(KEY, "api", base_url=stub.url, sample=1))
            with tracer.job("SendInvoice"):
                pass
            self.assertTrue(tracer.flush(5))
            (request,) = stub.requests
            self.assertEqual("/v1/traces", request["path"])
            self.assertEqual(f"Bearer {KEY}", request["headers"]["Authorization"])
            self.assertEqual("application/json", request["headers"]["Content-Type"])
            self.assertEqual(["SendInvoice"], stub.names())

    def test_a_redirect_is_not_followed_and_an_error_is_not_tried_again(self) -> None:
        for status in (307, 401, 503):
            with self.subTest(status), StubServer(status) as stub:
                self.assertFalse(deliver(stub.url))
                self.assertEqual(1, len(stub.requests))

    def test_a_server_that_is_slow_or_not_there_is_given_up(self) -> None:
        with StubServer(delay=4) as stub:
            started = time.monotonic()
            self.assertFalse(deliver(stub.url))
            self.assertLess(time.monotonic() - started, 3.5)
        with socket.socket() as unused:
            unused.bind(("127.0.0.1", 0))
            self.assertFalse(deliver(f"http://127.0.0.1:{unused.getsockname()[1]}"))

    def test_a_process_that_ends_still_sends_its_traces(self) -> None:
        script = "from custd import Tracer\nwith Tracer.from_env('api').job('script'): pass"
        with StubServer() as stub:
            self._run(script, stub)
            self.assertEqual(["script"], stub.names())

    @unittest.skipUnless(hasattr(os, "fork"), "needs fork")
    def test_a_pre_fork_server_sends_from_each_process(self) -> None:
        # The parent has sent before it forks, so its thread, and a lock that is held, do not exist in the children.
        script = """
import os, sys, warnings
warnings.simplefilter("ignore", DeprecationWarning)  # Python advises against what is tested here
from custd import Tracer, current_trace_ids
tracer = Tracer.from_env("api")
def work(name):
    with tracer.job(name):
        pass
    assert tracer.flush(5)
work("parent before")
with tracer.job("parent around"), tracer._sender._kept_lock, tracer._sender._start_lock:
    children = []
    for number in range(2):
        child = os.fork()
        if child == 0:
            assert current_trace_ids() is None
            work(f"child {number}")
            sys.exit(0)
        children.append(child)
    assert [os.waitpid(child, 0)[1] for child in children] == [0, 0]
work("parent after")
"""
        with StubServer() as stub:
            self._run(script, stub)
            self.assertEqual(["child 0", "child 1", "parent after", "parent around", "parent before"], stub.names())

    def _run(self, script: str, stub: StubServer) -> None:
        env = {**os.environ, "PYTHONPATH": SOURCE, "CUSTD_TRACE_KEY": KEY, "CUSTD_TRACE_SAMPLE": "1"}
        subprocess.run([sys.executable, "-c", script], env=env | {"CUSTD_API_URL": stub.url}, check=True, timeout=30)


if __name__ == "__main__":
    unittest.main()
