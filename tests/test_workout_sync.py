import copy
import json
import unittest
from pathlib import Path

from backend.sync_garmin.workout_sync import build_workout, select_workout, sync_workout


def sample():
    return json.loads(Path("examples/garmin/5k-baseline.json").read_text())


class FakeGarmin:
    def __init__(self):
        self.workouts = []
        self.calendar = []
        self.uploads = self.schedules = self.updates = 0
        self.bad_readback = False
        self.bad_calendar = False
        self.drop_schedule = False

    def get_workouts(self, start, limit):
        return self.workouts[start : start + limit]

    def get_scheduled_workouts(self, year, month):
        return (
            {} if self.bad_calendar else {"calendarItems": copy.deepcopy(self.calendar)}
        )

    def upload_workout(self, payload):
        self.uploads += 1
        row = copy.deepcopy(payload) | {"workoutId": 42}
        self.workouts.append(row)
        return {"workoutId": 42}

    def update_workout(self, workout_id, payload):
        self.updates += 1
        for i, row in enumerate(self.workouts):
            if row["workoutId"] == workout_id:
                self.workouts[i] = copy.deepcopy(payload)
                return self.workouts[i]
        raise KeyError(workout_id)

    def get_workout_by_id(self, workout_id):
        row = copy.deepcopy(
            next(w for w in self.workouts if w["workoutId"] == workout_id)
        )
        if self.bad_readback:
            row["workoutSegments"][0]["workoutSteps"][0]["endConditionValue"] = 5
        return row

    def schedule_workout(self, workout_id, day):
        self.schedules += 1
        if not self.drop_schedule:
            self.calendar.append({"workoutId": workout_id, "date": day, "id": 9})


class WorkoutSyncTest(unittest.TestCase):
    def test_baseline_payload(self):
        day, prefix, payload = build_workout(sample())
        self.assertEqual(str(day), "2026-12-26")
        steps = payload["workoutSegments"][0]["workoutSteps"]
        self.assertEqual(
            [s["endConditionValue"] for s in steps], [1500, 1000, 3000, 1000, 1000]
        )
        self.assertEqual(sum(s["endConditionValue"] for s in steps), 7500)
        self.assertAlmostEqual(steps[2]["targetValueOne"], 1000 / 310)
        self.assertAlmostEqual(steps[2]["targetValueTwo"], 1000 / 300)
        self.assertEqual(steps[3]["targetType"]["workoutTargetTypeId"], 1)
        self.assertEqual(payload["workoutName"], "12.26 测试5K")
        self.assertTrue(payload["description"].splitlines()[-1].startswith(prefix))
        self.assertEqual(payload, build_workout(sample())[2])

    def test_select_weekly_plan_task(self):
        task = dict(sample(), type="run")
        del task["date"]
        doc = {"weeks": [{"days": [{"date": "2026-12-26", "tasks": [task]}]}]}
        self.assertEqual(
            build_workout(select_workout(doc, "w52-5")), build_workout(sample())
        )
        with self.assertRaises(ValueError):
            select_workout(doc, "missing")

    def test_invalid_total(self):
        plan = sample()
        plan["distanceKm"] = 8
        with self.assertRaises(ValueError):
            build_workout(plan)

    def test_reversed_pace(self):
        plan = sample()
        plan["workout"]["steps"][0]["pace"] = ["7:00", "6:15"]
        with self.assertRaises(ValueError):
            build_workout(plan)

    def test_unknown_constraint(self):
        plan = sample()
        plan["workout"]["steps"][0]["heartRate"] = 130
        with self.assertRaises(ValueError):
            build_workout(plan)

    def test_idempotency(self):
        api = FakeGarmin()
        result = sync_workout(api, sample())
        self.assertTrue(result["calendarVerified"])
        self.assertFalse(result["deviceSyncVerified"])
        sync_workout(api, sample())
        self.assertEqual((api.uploads, api.schedules, api.updates), (1, 1, 0))

    def test_legacy_workout_renamed_in_place(self):
        api = FakeGarmin()
        day, _, payload = build_workout(sample())
        old_name = payload["description"].splitlines()[-1]
        self.assertEqual(old_name, "RUN-20261226-w52-5-0818612737")
        api.upload_workout(
            payload | {"workoutName": old_name, "description": sample()["title"]}
        )
        api.schedule_workout(42, str(day))
        result = sync_workout(api, sample())
        self.assertEqual(result["workoutId"], 42)
        self.assertEqual(result["workoutName"], "12.26 测试5K")
        self.assertTrue(result["calendarVerified"])
        sync_workout(api, sample())
        self.assertEqual((api.uploads, api.schedules, api.updates), (1, 1, 1))

    def test_previous_display_name_renamed_in_place(self):
        api = FakeGarmin()
        day, _, payload = build_workout(sample())
        api.upload_workout(payload | {"workoutName": "12月26日 5km速度测试"})
        api.schedule_workout(42, str(day))
        result = sync_workout(api, sample())
        self.assertEqual(result["workoutId"], 42)
        self.assertEqual(result["workoutName"], "12.26 测试5K")
        self.assertEqual((api.uploads, api.schedules, api.updates), (1, 1, 1))

    def test_unowned_name_collision_stops(self):
        api = FakeGarmin()
        _, _, payload = build_workout(sample())
        api.upload_workout(payload | {"description": "Other workout"})
        with self.assertRaises(RuntimeError):
            sync_workout(api, sample())
        self.assertEqual((api.uploads, api.schedules, api.updates), (1, 0, 0))

    def test_revision_stops_without_mutation(self):
        api = FakeGarmin()
        sync_workout(api, sample())
        plan = sample()
        plan["title"] = "Changed"
        with self.assertRaises(RuntimeError):
            sync_workout(api, plan)
        self.assertEqual((api.uploads, api.schedules), (1, 1))

    def test_unknown_calendar_stops_before_write(self):
        api = FakeGarmin()
        api.bad_calendar = True
        with self.assertRaises(TypeError):
            sync_workout(api, sample())
        self.assertEqual(api.uploads, 0)

    def test_readback_mismatch_blocks_schedule(self):
        api = FakeGarmin()
        api.bad_readback = True
        with self.assertRaises(RuntimeError):
            sync_workout(api, sample())
        self.assertEqual(api.schedules, 0)

    def test_calendar_readback_failure(self):
        api = FakeGarmin()
        api.drop_schedule = True
        with self.assertRaises(RuntimeError):
            sync_workout(api, sample())
        self.assertEqual(api.uploads, 1)


if __name__ == "__main__":
    unittest.main()
