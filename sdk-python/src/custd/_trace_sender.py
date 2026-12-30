"""Sends finished traces from one background thread. A trace that cannot be sent is lost, and nothing is raised."""

from __future__ import annotations

import atexit
import functools
import http.client
import os
import queue
import ssl
import threading
import time
import urllib.error
import urllib.request
import weakref
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

from .transport import AdminTransport, TransportResult, _KeepRedirect

__all__: list[str] = []

_QUEUE_SIZE = 128
_PAUSE_NS = 30 * 1_000_000_000
_CONNECT_TIMEOUT_SECONDS = 1.0
_TIMEOUT_SECONDS = 2.0
# Bounds what one process adds to its sample when everything fails at once.
_MAX_KEPT_PER_MINUTE = 120
_MINUTE_NS = 60 * 1_000_000_000
#: How long the end of a process waits for the traces that are not sent yet.
FLUSH_SECONDS = 2.0


@dataclass(frozen=True)
class TraceDelivery:
    """One finished trace, ready to send. Its headers hold the trace key."""

    url: str
    headers: dict[str, str] = field(repr=False)
    body: bytes


class TraceSender:
    """What one process sends: a bounded queue, the thread that empties it, and the limit on kept traces.

    The thread starts with the first trace, in the process that made it, so a server that forks its workers after it
    loaded the application gets one in each worker. ``forget`` is for a child of a process that already had one.
    """

    def __init__(self, clock: Callable[[], int], transport: AdminTransport | None) -> None:
        self._clock = clock
        self._transport = transport or _post_once
        self.forget()
        _SENDERS.add(self)

    def forget(self) -> None:
        """Start again without the thread, the locks and the waiting traces of the process this one was forked from."""
        self._queue: queue.Queue[TraceDelivery] = queue.Queue(_QUEUE_SIZE)
        self._thread: threading.Thread | None = None
        self._start_lock = threading.Lock()
        self._failed_at_ns: int | None = None
        self._kept_lock = threading.Lock()
        self._minute = 0
        self._kept_this_minute = 0

    def has_room(self, *, take: bool) -> bool:
        """Whether one more trace that chance did not pick may be sent this minute, and with take, count it."""
        minute = self._clock() // _MINUTE_NS
        with self._kept_lock:
            if minute != self._minute:
                self._minute = minute
                self._kept_this_minute = 0
            has_room = self._kept_this_minute < _MAX_KEPT_PER_MINUTE
            if has_room and take:
                self._kept_this_minute += 1
            return has_room

    def enqueue(self, delivery: TraceDelivery) -> None:
        try:
            self._queue.put_nowait(delivery)
        except queue.Full:
            return
        with self._start_lock:
            if self._thread is None or not self._thread.is_alive():
                self._thread = threading.Thread(target=self._run, args=(self._queue,), name="custd-traces", daemon=True)
                self._thread.start()

    def flush(self, timeout: float) -> bool:
        """Wait until every waiting trace was tried. False when that took longer than timeout seconds."""
        waiting = self._queue
        with waiting.all_tasks_done:
            return waiting.all_tasks_done.wait_for(lambda: not waiting.unfinished_tasks, timeout)

    def deliver(self, delivery: TraceDelivery) -> bool:
        """Try once, and not at all for 30 seconds after a failure. False when Custd did not get the trace."""
        now = self._clock()
        # A failure in the future means that the clock was set back.
        if self._failed_at_ns is not None and 0 <= now - self._failed_at_ns < _PAUSE_NS:
            return False
        is_accepted = self._is_accepted(delivery)
        if not is_accepted:
            self._failed_at_ns = self._clock()
        return is_accepted

    def _is_accepted(self, delivery: TraceDelivery) -> bool:
        try:
            answer = self._transport("POST", delivery.url, delivery.body, delivery.headers, _TIMEOUT_SECONDS)
            return 200 <= int(answer["status"]) < 300
        except Exception:  # whatever went wrong, the trace is lost and the application goes on
            return False

    def _run(self, waiting: queue.Queue[TraceDelivery]) -> None:
        while True:
            delivery = waiting.get()
            try:
                self.deliver(delivery)
            finally:
                waiting.task_done()


# Registered once and not for each sender, because neither can be undone.
_SENDERS: weakref.WeakSet[TraceSender] = weakref.WeakSet()


def _forget_all() -> None:
    for sender in list(_SENDERS):
        sender.forget()


def _flush_all() -> None:
    deadline = time.monotonic() + FLUSH_SECONDS
    for sender in list(_SENDERS):
        sender.flush(max(0.0, deadline - time.monotonic()))


if hasattr(os, "register_at_fork"):  # Windows has no fork
    os.register_at_fork(after_in_child=_forget_all)
atexit.register(_flush_all)


class _TimedConnection(http.client.HTTPConnection):
    """Allows one second to connect, and what is left of the whole timeout for the rest."""

    def connect(self) -> None:
        started = time.monotonic()
        total = float(self.timeout or _TIMEOUT_SECONDS)
        self.timeout = min(total, _CONNECT_TIMEOUT_SECONDS)
        super().connect()
        self.sock.settimeout(max(0.1, total - (time.monotonic() - started)))


class _TimedSecureConnection(_TimedConnection, http.client.HTTPSConnection):
    pass


class _TimedHandler(urllib.request.HTTPHandler):
    def http_open(self, req: urllib.request.Request) -> http.client.HTTPResponse:
        return self.do_open(_TimedConnection, req)


class _TimedSecureHandler(urllib.request.HTTPSHandler):
    def __init__(self) -> None:
        self._tls = ssl.create_default_context()
        super().__init__(context=self._tls)

    def https_open(self, req: urllib.request.Request) -> http.client.HTTPResponse:
        return self.do_open(_TimedSecureConnection, req, context=self._tls)


@functools.cache
def _opener() -> urllib.request.OpenerDirector:
    return urllib.request.build_opener(_KeepRedirect, _TimedHandler, _TimedSecureHandler)


def _post_once(
    method: str, url: str, payload: dict[str, Any] | bytes | None, headers: dict[str, str], timeout: float
) -> TransportResult:
    """Send one request. The answer's body is not read, and a redirect is not followed: it would get the key."""
    data = payload if isinstance(payload, bytes) else None
    request = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with _opener().open(request, timeout=timeout) as response:
            return {"status": response.status}
    except urllib.error.HTTPError as error:
        with error:
            return {"status": error.code}
