"""The clock option every FakeCustd has: all the times it writes follow the clock it was given."""

from __future__ import annotations

import base64
import json
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd.testing import FakeCustd

ORG = "01950000-0000-7000-8000-000000000201"


class FakeClockTest(unittest.TestCase):
    def test_every_time_follows_the_given_clock(self) -> None:
        now = 1_797_600_000.0  # 2026-12-18T13:20:00Z
        fake = FakeCustd(now=lambda: now)
        app = fake.client().app

        payload = fake.mint_token().split(".")[1]
        claims = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
        self.assertEqual(claims["iat"], 1_797_600_000)

        job = app.jobs.enqueue({"jobKey": "digest", "targetUrl": "https://app.example.com/jobs/digest"})
        self.assertEqual(job["createdAt"], "2026-12-18T13:20:00Z")
        now += 60
        self.assertEqual(app.jobs.cancel(job["id"])["updatedAt"], "2026-12-18T13:21:00Z")

        app.inbox.update_preferences(
            "ada",
            {"quietHoursEnabled": True, "quietHoursStart": "13:00", "quietHoursEnd": "14:00", "timezone": "UTC"},
        )
        notice = {
            "sourceKey": "n-1",
            "recipientSubject": "ada",
            "eventKey": "reminder",
            "title": "Reminder",
            "body": "Soon",
            "recipientEmail": "ada@example.com",
            "preferredChannels": ["email"],
        }
        self.assertEqual(app.inbox.notify(notice)["delayedUntil"], "2026-12-18T14:00:00Z")
        now += 3600
        self.assertEqual(app.inbox.notify({**notice, "sourceKey": "n-2"})["status"], "queued")


if __name__ == "__main__":
    unittest.main()
