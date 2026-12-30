"""Sends an error report again after no answer, 429 or 5xx, from one background thread.

The event ID stays the same, so Custd knows a report that it already has. ``contract-fixtures/error-resend.json`` holds
the rule for every SDK.
"""

from __future__ import annotations

import atexit
import os
import random
import threading
import time
from collections.abc import Callable
from dataclasses import dataclass

__all__: list[str] = []

_WAITS_SECONDS = (2.0, 10.0, 30.0)
_JITTER = 0.2
_MAX_RETRY_AFTER_SECONDS = 60.0
_MAX_WAITING = 10
#: How long the end of a process waits for the last tries.
_CLOSE_SECONDS = 2.0


@dataclass(frozen=True)
class SendAnswer:
    """The answer to one try. ``status`` None means that none came."""

    status: int | None = None
    retry_after: str = ""

    @property
    def retry_after_seconds(self) -> float:
        """0 for a header that is not whole seconds."""
        text = self.retry_after.strip()
        return float(text) if text.isascii() and text.isdigit() else 0.0


def resend_wait(resends: int, answer: SendAnswer, chance: float) -> float | None:
    """How many seconds to wait before the next try, or None to give up. ``chance`` is from 0 to 1."""
    is_temporary = answer.status is None or answer.status == 429 or answer.status >= 500
    retry_after = answer.retry_after_seconds
    if not is_temporary or resends >= len(_WAITS_SECONDS) or retry_after > _MAX_RETRY_AFTER_SECONDS:
        return None
    return max(_WAITS_SECONDS[resends], retry_after) * (1 + _JITTER * chance)


@dataclass
class _Waiting:
    send: Callable[[], SendAnswer]
    due: float
    #: The server asked for no request before this time.
    not_before: float
    resends: int = 0


class ErrorResender:
    """Holds the reports that wait for another try, in memory only. Its thread runs only while there are any."""

    def __init__(self) -> None:
        self.forget()

    def forget(self) -> None:
        """Start again without the thread, the lock and the reports of the process this one was forked from."""
        self._changed = threading.Condition()
        self._waiting: list[_Waiting] = []
        self._thread: threading.Thread | None = None
        self._is_closing = False

    def offer(self, first: SendAnswer, send: Callable[[], SendAnswer]) -> bool:
        """Take over a report after its first try, and return at once. False means that it is not sent again.

        ``send`` never raises.
        """
        entry = self._schedule(_Waiting(send, 0, 0), first)
        if entry is None:
            return False
        with self._changed:
            if self._is_closing or len(self._waiting) >= _MAX_WAITING:
                return False
            if self._thread is None:
                thread = threading.Thread(target=self._run, name="custd-errors", daemon=True)
                try:
                    thread.start()
                except RuntimeError:  # the process has no thread to give, or is ending
                    return False
                self._thread = thread
            self._waiting.append(entry)
            self._changed.notify_all()
        return True

    def close(self, timeout: float) -> None:
        """Give each waiting report one last try, unless the server asked for no request yet."""
        with self._changed:
            self._is_closing = True
            self._changed.notify_all()
            thread = self._thread
        if thread is not None:
            thread.join(timeout)

    @staticmethod
    def _schedule(entry: _Waiting, answer: SendAnswer) -> _Waiting | None:
        wait = resend_wait(entry.resends, answer, random.random())
        if wait is None:
            return None
        now = time.monotonic()
        return _Waiting(entry.send, now + wait, now + answer.retry_after_seconds, entry.resends)

    def _run(self) -> None:
        while (entry := self._next()) is not None:
            answer = entry.send()
            entry.resends += 1
            again = self._schedule(entry, answer)
            with self._changed:
                self._waiting.remove(entry)
                if again is not None and not self._is_closing:
                    self._waiting.append(again)

    def _next(self) -> _Waiting | None:
        """Wait for the report that is due first. It stays in the list while it is sent, so it keeps its place."""
        with self._changed:
            while True:
                now = time.monotonic()
                if self._is_closing:
                    self._waiting = [entry for entry in self._waiting if entry.not_before <= now]
                if not self._waiting:
                    self._thread = None
                    return None
                entry = min(self._waiting, key=lambda waiting: waiting.due)
                if self._is_closing or entry.due <= now:
                    return entry
                self._changed.wait(entry.due - now)


#: One for the whole process, so that many clients do not hold more reports than one does.
error_resender = ErrorResender()

if hasattr(os, "register_at_fork"):  # Windows has no fork
    os.register_at_fork(after_in_child=error_resender.forget)
atexit.register(error_resender.close, _CLOSE_SECONDS)
