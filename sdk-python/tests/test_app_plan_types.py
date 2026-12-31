import json
import unittest

import custd
from custd import (
    APP_ITEM_KIND_PLAN,
    AppForecastInterval,
    AppItemPlan,
    AppPlan,
    AppPlanForecast,
    AppPlanPart,
    AppPlanPartForecast,
    AppPlanPartUpdate,
    AppPlanProgressBand,
    AppPlanProgressPoint,
    AppPlanUpdate,
)
from custd._wire import decode, decode_strict, plain

SHARE = "s" * 43


class AppPlanTypesTests(unittest.TestCase):
    def test_exports_coexist_with_billing_app_plan(self) -> None:
        self.assertEqual(APP_ITEM_KIND_PLAN, "plan")
        self.assertIsNot(AppItemPlan, AppPlan)
        self.assertIs(custd.AppItemPlan, AppItemPlan)
        self.assertIs(custd.AppForecastInterval, AppForecastInterval)

    def test_plan_and_update_json_round_trip(self) -> None:
        cleared_part: AppPlanPart = {
            "itemUuid": "11111111-2222-4333-8444-555555555555",
            "required": False,
            "prerequisites": [],
            "missing": False,
            "durationMinDays": None,
            "durationMaxDays": None,
            "durationStartedAt": None,
        }
        waiting_part: AppPlanPart = {
            "itemUuid": "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
            "required": True,
            "prerequisites": ["11111111-2222-4333-8444-555555555555"],
            "durationMinDays": 3,
            "durationMaxDays": 5.5,
            "durationStartedAt": "2026-12-01T00:00:00Z",
        }
        plan: AppItemPlan = {
            "name": "Launch",
            "revision": 2,
            "deadline": "2026-12-11T00:00:00Z",
            "parts": [cleared_part, waiting_part],
        }

        wire = json.dumps(plain(plan))
        decoded = decode_strict(AppItemPlan, json.loads(wire))
        self.assertEqual(decoded, plan)
        self.assertIsNone(decoded["parts"][0]["durationMinDays"])
        self.assertEqual(decoded["parts"][1]["durationMinDays"], 3)
        self.assertEqual(decoded["parts"][1]["durationMaxDays"], 5.5)
        self.assertEqual(decoded["parts"][1]["durationStartedAt"], "2026-12-01T00:00:00Z")

        update_parts: list[AppPlanPartUpdate] = [
            {
                "itemUuid": "11111111-2222-4333-8444-555555555555",
                "required": False,
                "prerequisites": [],
                "missing": False,
                "linkToken": SHARE,
                "durationMinDays": None,
                "durationMaxDays": None,
                "durationStartedAt": None,
            },
            {
                "itemUuid": "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
                "required": True,
                "prerequisites": ["11111111-2222-4333-8444-555555555555"],
                "durationMinDays": 2,
                "durationMaxDays": 4,
                "durationStartedAt": "2026-12-02T00:00:00Z",
            },
        ]
        update: AppPlanUpdate = {
            "expectedRevision": 2,
            "deadline": "2026-12-11T00:00:00Z",
            "parts": update_parts,
        }

        decoded_update = decode_strict(AppPlanUpdate, json.loads(json.dumps(plain(update))))
        self.assertEqual(decoded_update, update)
        self.assertNotIn(SHARE, repr(decoded_update["parts"][0]))
        self.assertIn("[REDACTED]", repr(decoded_update["parts"][0]))

    def test_plan_forecast_json_round_trip(self) -> None:
        done_part: AppPlanPartForecast = {
            "itemUuid": "11111111-2222-4333-8444-555555555555",
            "required": True,
            "criticalPathFraction": 0,
            "completedAt": "2026-12-01T09:00:00Z",
        }
        active_part: AppPlanPartForecast = {
            "itemUuid": "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
            "required": True,
            "criticalPathFraction": 0.75,
            "completionMedian": "2026-12-11T12:00:00Z",
            "completionInterval": {
                "confidence": 0.9,
                "lower": "2026-12-10T00:00:00Z",
                "upper": "2026-12-13T00:00:00Z",
            },
            "horizonMissFraction": 0.02,
        }
        observed: AppPlanProgressPoint = {"at": "2026-12-01T09:00:00Z", "completed": 1}
        projected: AppPlanProgressBand = {
            "at": "2026-12-11T12:00:00Z",
            "lower": 1.0,
            "median": 2.0,
            "upper": 2.0,
        }
        forecast: AppPlanForecast = {
            "revision": 2,
            "asOf": "2026-12-02T00:00:00Z",
            "horizon": "2027-01-01T00:00:00Z",
            "model": "plan_monte_carlo",
            "requiredParts": 2,
            "completedParts": 1,
            "canceledParts": 1,
            "missingParts": [],
            "deadlineProbability": 0.84,
            "median": "2026-12-11T12:00:00Z",
            "previousMedian": "2026-12-12T00:00:00Z",
            "lower": "2026-12-10T00:00:00Z",
            "upper": "2026-12-13T00:00:00Z",
            "horizonMissFraction": 0.05,
            "observedProgress": [observed],
            "projectedProgress": [projected],
            "parts": [done_part, active_part],
        }

        wire = json.dumps(plain(forecast))
        decoded = decode_strict(AppPlanForecast, json.loads(wire))
        self.assertEqual(decoded, forecast)

        # Null lists from Go servers normalize to empty lists via decode.
        minimal_wire = {
            "revision": 1,
            "asOf": "2026-12-02T00:00:00Z",
            "horizon": "2027-01-01T00:00:00Z",
            "model": "plan_monte_carlo",
            "requiredParts": 0,
            "completedParts": 0,
            "missingParts": None,
        }
        decoded_minimal = decode(AppPlanForecast, minimal_wire)
        self.assertEqual(decoded_minimal["missingParts"], [])


if __name__ == "__main__":
    unittest.main()
