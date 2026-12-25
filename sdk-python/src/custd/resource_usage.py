"""Watching what a hosted app or a client's own system uses right now."""

from __future__ import annotations

import threading
from collections.abc import Callable, Iterator
from datetime import UTC, datetime
from typing import TypeVar, cast

from .analytics_events import TelemetrySystemLive
from .shared_types import ResourceUsageLive

__all__ = ["watch_resource_usage"]

# Keeps an answer without a usable interval from becoming a tight loop.
_MIN_INTERVAL_SECONDS = 5
# The wait after a read that failed before any reading arrived.
_FIRST_INTERVAL_SECONDS = 15
# Gives a sample time to arrive before it is asked for.
_SETTLE_SECONDS = 0.5

_Reading = TypeVar("_Reading", ResourceUsageLive, TelemetrySystemLive)


def watch_resource_usage(
    read: Callable[[], _Reading],
    *,
    stop: threading.Event | None = None,
    on_error: Callable[[Exception], None] | None = None,
) -> Iterator[_Reading]:
    """Read live usage now and again each time a new sample is due, until ``stop`` is set or the loop is left.

    ``for live in watch_resource_usage(lambda: client.app_hosting.usage_live(env), stop=stop): ...``

    To watch one of a client's own systems, read ``client.analytics.get_telemetry_system_live`` instead.

    ``stop``: Set it from another thread to end the watch at once, also while it waits.
    ``on_error``: Receives a failed read; the watch then goes on after one interval. Without it, a failed read raises.
    """
    stopped = stop or threading.Event()
    interval: float = _FIRST_INTERVAL_SECONDS
    while not stopped.is_set():
        try:
            reading = read()
        except Exception as error:
            if on_error is None:
                raise
            on_error(error)
            delay = interval
        else:
            live = _usage(reading)
            interval = _interval_seconds(live)
            delay = _delay_seconds(live, datetime.now(UTC))
            yield reading
        stopped.wait(delay)


def _usage(reading: ResourceUsageLive | TelemetrySystemLive) -> ResourceUsageLive:
    if "usage" in reading:
        return cast(TelemetrySystemLive, reading)["usage"]
    return reading


def _delay_seconds(live: ResourceUsageLive, now: datetime) -> float:
    """The time until the next sample, or one interval when the clocks disagree."""
    interval = _interval_seconds(live)
    try:
        wait = (datetime.fromisoformat(live["nextSampleAt"]) - now).total_seconds()
    except (TypeError, ValueError):
        return interval
    return wait + _SETTLE_SECONDS if 0 < wait <= interval else interval


def _interval_seconds(live: ResourceUsageLive) -> float:
    return max(live["intervalSeconds"], _MIN_INTERVAL_SECONDS)
