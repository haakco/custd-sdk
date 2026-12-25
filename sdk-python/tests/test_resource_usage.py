"""Watching live usage: when it reads again, how it stops and what it does with a failed read."""

import pathlib
import sys
import threading
import unittest
from datetime import UTC, datetime, timedelta
from typing import Any

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd import CustdClient, watch_resource_usage
from custd.resource_usage import _delay_seconds

NOW = datetime(2026, 12, 25, 10, tzinfo=UTC)
ENV: Any = {"companySlug": "acme", "projectEnvironmentUuid": "env-1"}


def live(next_sample_at: str = "", interval_seconds: int = 10) -> Any:
    return {"source": "own_system", "nextSampleAt": next_sample_at, "intervalSeconds": interval_seconds}


class RecordingStop(threading.Event):
    """Records each wait instead of sleeping, and stops after the given number of them."""

    def __init__(self, waits: int) -> None:
        super().__init__()
        self.left = waits
        self.waited: list[float | None] = []

    def wait(self, timeout: float | None = None) -> bool:
        self.waited.append(timeout)
        self.left -= 1
        if self.left == 0:
            self.set()
        return self.is_set()


class ResourceUsageWatchTest(unittest.TestCase):
    def test_the_wait_follows_the_next_sample_and_is_never_a_tight_loop(self) -> None:
        for name, next_sample_at, interval, want in (
            ("waits for the next sample", "2026-12-25T10:00:09Z", 15, 9.5),
            ("a fraction with nanoseconds", "2026-12-25T10:00:09.000000001Z", 15, 9.5),
            ("a sample time that passed", "2026-12-25T09:00:00Z", 15, 15),
            ("a sample time too far ahead", "2026-12-25T11:00:00Z", 15, 15),
            ("an unreadable sample time", "", 15, 15),
            ("a sample time without a zone", "2026-12-25T10:00:09", 15, 15),
            ("no interval", "2026-12-25T10:00:00Z", 0, 5),
        ):
            with self.subTest(name):
                self.assertEqual(_delay_seconds(live(next_sample_at, interval), NOW), want)

    def test_it_reads_until_it_is_stopped(self) -> None:
        stop = RecordingStop(waits=2)
        soon = (datetime.now(UTC) + timedelta(hours=1)).isoformat()
        readings = list(watch_resource_usage(lambda: live(soon), stop=stop))
        self.assertEqual(len(readings), 2)
        self.assertEqual(stop.waited, [10, 10])

    def test_an_own_system_is_followed_by_its_usage(self) -> None:
        stop = RecordingStop(waits=1)
        reading: Any = {"system": {"name": "web-1"}, "usage": live(interval_seconds=30)}
        self.assertEqual(list(watch_resource_usage(lambda: reading, stop=stop)), [reading])
        self.assertEqual(stop.waited, [30])

    def test_a_stopped_watch_does_not_read(self) -> None:
        stop = threading.Event()
        stop.set()
        self.assertEqual(list(watch_resource_usage(lambda: self.fail("read"), stop=stop)), [])

    def test_a_failed_read_is_raised_when_nothing_handles_it(self) -> None:
        def read() -> Any:
            raise ConnectionError("hosting unavailable")

        with self.assertRaisesRegex(ConnectionError, "hosting unavailable"):
            next(watch_resource_usage(read))

    def test_a_failed_read_is_reported_and_the_watch_goes_on(self) -> None:
        answers: list[Any] = [ConnectionError("hosting unavailable"), live()]
        errors: list[Exception] = []

        def read() -> Any:
            answer = answers.pop(0)
            if isinstance(answer, Exception):
                raise answer
            return answer

        stop = RecordingStop(waits=2)
        self.assertEqual(list(watch_resource_usage(read, stop=stop, on_error=errors.append)), [live()])
        self.assertEqual([str(error) for error in errors], ["hosting unavailable"])
        self.assertEqual(stop.waited, [15, 10])


class AppHostingUsageTest(unittest.TestCase):
    def test_a_missing_reading_is_apart_from_zero_and_absent_lists_are_empty(self) -> None:
        sent: list[str] = []

        def transport(method: str, url: str, payload: Any, headers: Any, timeout: Any) -> dict[str, Any]:
            sent.append(url)
            current = {"time": "2026-12-25T10:00:00Z", "cpuCores": 0}
            return {"status": 200, "body": {"total": {"current": current}, "parts": None, "events": None}}

        hosting = CustdClient(base_url="http://localhost:8080", token="t", admin_transport=transport).app_hosting
        report = hosting.usage(ENV, "7d")
        self.assertTrue(sent[0].endswith("/environments/env-1/usage?range=7d"))
        self.assertEqual(report["total"]["current"].get("cpuCores"), 0)
        self.assertNotIn("memoryBytes", report["total"]["current"])
        self.assertEqual((report["parts"], report["events"]), ([], []))


if __name__ == "__main__":
    unittest.main()
