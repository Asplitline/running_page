"""Explicit, single-workout Garmin Connect sync; dry run by default.

Run offline: python -m backend.sync_garmin.workout_sync examples/garmin/5k-baseline.json
Live: see docs/garmin-workout-sync.md. No credentials are loaded by a dry run.
"""

import argparse
import hashlib
import json
import math
import re
import sys
from datetime import date, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

SPORT = {"sportTypeId": 1, "sportTypeKey": "running", "displayOrder": 1}
STEP_TYPES = {
    "warmup": (1, "warmup"),
    "run": (3, "interval"),
    "recovery": (4, "recovery"),
    "cooldown": (2, "cooldown"),
}


def pace_seconds(value):
    if not isinstance(value, str) or not re.fullmatch(r"\d{1,2}:[0-5]\d", value):
        raise ValueError("Pace must be M:SS (minutes per kilometre)")
    minute, second = map(int, value.split(":"))
    seconds = minute * 60 + second
    if seconds < 120 or seconds > 1200:
        raise ValueError("Pace out of supported range (2:00–20:00/km)")
    return seconds


def positive_number(value, label):
    if (
        isinstance(value, bool)
        or not isinstance(value, (int, float))
        or not math.isfinite(value)
        or value <= 0
    ):
        raise ValueError(f"{label} must be a positive finite number")
    return float(value)


def select_workout(document, task_id=None):
    """Accept a standalone workout or an explicit task in runing/plans.json."""
    if task_id is None:
        if "weeks" in document:
            raise ValueError("--task-id required for a weekly plan file")
        return document
    found = []
    for week in document.get("weeks", []):
        for day in week["days"]:
            for task in day["tasks"]:
                if task.get("id") == task_id:
                    found.append(dict(task, date=day["date"]))
    if len(found) != 1 or found[0].get("type") != "run" or "workout" not in found[0]:
        raise ValueError("Expected exactly one matching structured run task")
    return found[0]


def build_workout(plan):
    """Convert a structured running session to Garmin's workout JSON (SI units)."""
    day = date.fromisoformat(plan["date"])
    task_id = plan["id"]
    if not isinstance(task_id, str) or not re.fullmatch(
        r"[A-Za-z0-9_-]{1,24}", task_id
    ):
        raise ValueError("Invalid task id")
    title = plan["title"]
    if not isinstance(title, str) or not title.strip():
        raise ValueError("A nonempty title is required")
    workout = plan["workout"]
    if workout.get("sport") != "running":
        raise ValueError("Only running workouts are supported in this MVP")
    steps = workout["steps"]
    if not isinstance(steps, list) or not 1 <= len(steps) <= 50:
        raise ValueError("Expected 1–50 workout steps")
    result, total_distance, estimated = [], 0.0, 0.0
    for index, step in enumerate(steps, 1):
        if set(step) - {"type", "distanceKm", "durationSeconds", "pace"}:
            raise ValueError("Unknown step field; refusing to omit constraints")
        kind = step["type"]
        if kind not in STEP_TYPES:
            raise ValueError(f"Unsupported step type: {kind}")
        step_id, key = STEP_TYPES[kind]
        has_distance, has_time = "distanceKm" in step, "durationSeconds" in step
        if has_distance == has_time:
            raise ValueError(
                "Each step requires exactly one duration: distanceKm or durationSeconds"
            )
        if has_distance:
            value = positive_number(step["distanceKm"], "distanceKm") * 1000
            if value > 100000:
                raise ValueError("Step distance exceeds 100 km")
            condition_id, condition_key = 3, "distance"
            total_distance += value
        else:
            value = positive_number(step["durationSeconds"], "durationSeconds")
            if value > 86400:
                raise ValueError("Step duration exceeds 24 hours")
            condition_id, condition_key = 2, "time"
        dto = {
            "type": "ExecutableStepDTO",
            "stepOrder": index,
            "stepType": {
                "stepTypeId": step_id,
                "stepTypeKey": key,
                "displayOrder": step_id,
            },
            "endCondition": {
                "conditionTypeId": condition_id,
                "conditionTypeKey": condition_key,
                "displayOrder": condition_id,
                "displayable": True,
            },
            "endConditionValue": value,
            "targetType": {
                "workoutTargetTypeId": 1,
                "workoutTargetTypeKey": "no.target",
                "displayOrder": 1,
            },
        }
        estimate_pace = (
            360  # only for estimatedDurationInSecs, never an implicit target
        )
        if "pace" in step:
            pace = step["pace"]
            if not isinstance(pace, list) or len(pace) != 2:
                raise ValueError("Pace must be [fast, slow]")
            fast, slow = map(pace_seconds, pace)
            if fast >= slow:
                raise ValueError("Pace range must be ordered fast to slow")
            dto["targetType"] = {
                "workoutTargetTypeId": 6,
                "workoutTargetTypeKey": "pace.zone",
                "displayOrder": 6,
            }
            dto["targetValueOne"] = 1000 / slow
            dto["targetValueTwo"] = 1000 / fast
            estimate_pace = (fast + slow) / 2
        estimated += value / 1000 * estimate_pace if has_distance else value
        result.append(dto)
    if "distanceKm" in plan:
        if any("durationSeconds" in step for step in steps):
            raise ValueError("Cannot validate total distance for a time-based step")
        if not math.isclose(
            total_distance,
            positive_number(plan["distanceKm"], "distanceKm") * 1000,
            abs_tol=0.01,
        ):
            raise ValueError("Step distances do not sum to the declared total")
    prefix = f"RUN-{day:%Y%m%d}-{task_id}-"
    stable = json.dumps(
        {"steps": result, "title": title},
        sort_keys=True,
        ensure_ascii=False,
        allow_nan=False,
    )
    identity = prefix + hashlib.sha256(stable.encode()).hexdigest()[:10]
    label = plan.get("displayName", title)
    if not isinstance(label, str) or not label.strip() or "\n" in label:
        raise ValueError("A nonempty single-line displayName is required")
    name = f"{day:%m.%d} {label.strip()}"
    return (
        day,
        prefix,
        {
            "workoutName": name,
            "description": f"{title}\n{identity}",
            "sportType": dict(SPORT),
            "estimatedDurationInSecs": round(estimated),
            "workoutSegments": [
                {"segmentOrder": 1, "sportType": dict(SPORT), "workoutSteps": result}
            ],
        },
    )


def verify_workout(expected, actual):
    """Read back distance, step type, and pace bounds before scheduling."""

    def flatten(payload):
        segments = payload["workoutSegments"]
        if len(segments) != 1:
            raise RuntimeError("Unexpected Garmin segment count")
        return segments[0]["workoutSteps"]

    a, b = flatten(expected), flatten(actual)
    if expected["workoutName"] != actual.get("workoutName") or len(a) != len(b):
        raise RuntimeError(
            "Garmin workout name or step count differs; inspect manually"
        )
    if actual.get("sportType", {}).get("sportTypeId") != SPORT["sportTypeId"]:
        raise RuntimeError("Garmin workout is not running")
    for x, y in zip(a, b):
        for key in ("stepOrder",):
            if x[key] != y.get(key):
                raise RuntimeError("Garmin step order differs")
        for key, id_key in (
            ("stepType", "stepTypeId"),
            ("endCondition", "conditionTypeId"),
            ("targetType", "workoutTargetTypeId"),
        ):
            if x[key][id_key] != (y.get(key) or {}).get(id_key):
                raise RuntimeError(f"Garmin {key} differs; inspect manually")
        for key in ("endConditionValue", "targetValueOne", "targetValueTwo"):
            if key in x and (
                y.get(key) is None
                or not math.isclose(x[key], float(y[key]), abs_tol=0.01)
            ):
                raise RuntimeError(f"Garmin {key} differs; inspect manually")


def calendar_entries(api, day):
    response = api.get_scheduled_workouts(day.year, day.month)
    if not isinstance(response, dict) or not isinstance(
        response.get("calendarItems"), list
    ):
        raise TypeError("Unexpected calendar response; refusing to write")
    return response["calendarItems"]


def sync_workout(api, plan):
    """Create or reuse one workout, migrating only its display name and description."""
    day, prefix, payload = build_workout(plan)
    name = payload["workoutName"]
    identity = payload["description"].splitlines()[-1]
    date_prefixes = (f"{day:%m.%d} ", f"{day.month}月{day.day}日 ")
    # Fail closed if pagination doesn't terminate or the response format changes.
    matches = []
    for offset in range(0, 10000, 100):
        page = api.get_workouts(start=offset, limit=100)
        if not isinstance(page, list):
            raise TypeError("Unexpected workout list response; refusing to write")
        for row in page:
            current_name = row.get("workoutName") or ""
            if current_name.startswith(prefix):
                matches.append((row, current_name))
                continue
            if current_name.startswith(date_prefixes) or prefix in (
                row.get("description") or ""
            ):
                detail = api.get_workout_by_id(int(row["workoutId"]))
                markers = [
                    line
                    for line in (detail.get("description") or "").splitlines()
                    if line.startswith(prefix)
                ]
                if markers:
                    matches.append((detail, markers[0]))
                elif current_name == name:
                    raise RuntimeError("Workout name already exists; inspect manually")
        if len(page) < 100:
            break
    else:
        raise RuntimeError("Workout list exceeds scan limit; refusing to write")
    if len(matches) > 1 or (matches and matches[0][1] != identity):
        raise RuntimeError(
            "Earlier/duplicate revision exists; reconcile manually before syncing"
        )
    entries = calendar_entries(api, day)  # preflight calendar before any write
    if matches:
        workout_id = int(matches[0][0]["workoutId"])
        current = api.get_workout_by_id(workout_id)
        current_marker = (current.get("description") or "").splitlines()[-1:]
        if current["workoutName"] != identity and current_marker != [identity]:
            raise RuntimeError("Workout identity changed; inspect manually")
        verify_workout(payload | {"workoutName": current["workoutName"]}, current)
        if (
            current["workoutName"] != name
            or current.get("description") != payload["description"]
        ):
            updated = current | {
                "workoutName": name,
                "description": payload["description"],
            }
            api.update_workout(workout_id, updated)
    else:
        created = api.upload_workout(payload)
        workout_id = int(created["workoutId"])
    actual = api.get_workout_by_id(workout_id)
    verify_workout(payload, actual)
    if (actual.get("description") or "").splitlines()[-1:] != [identity]:
        raise RuntimeError("Workout identity not verified; inspect manually")

    def matched(items):
        return [
            entry
            for entry in items
            if str(entry.get("workoutId")) == str(workout_id)
            and entry.get("date") == day.isoformat()
        ]

    existing = matched(entries)
    if len(existing) > 1:
        raise RuntimeError("Duplicate schedule exists; inspect manually")
    if not existing:
        api.schedule_workout(workout_id, day.isoformat())
    verified = matched(calendar_entries(api, day))
    if len(verified) != 1:
        raise RuntimeError(
            "Calendar write not verified; check Garmin Connect before retrying"
        )
    return {
        "workoutId": workout_id,
        "date": day.isoformat(),
        "workoutName": name,
        "calendarVerified": True,
        "deviceSyncVerified": False,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("plan", type=Path)
    parser.add_argument(
        "--task-id", help="Select one structured run task in runing/plans.json"
    )
    parser.add_argument(
        "--apply",
        action="store_true",
        help="Actually create/schedule the single workout",
    )
    parser.add_argument(
        "--tokenstore",
        type=Path,
        help="Private local Garmin token file (never commit or cache)",
    )
    parser.add_argument("--is-cn", action="store_true")
    args = parser.parse_args()
    try:
        plan = select_workout(
            json.loads(args.plan.read_text(encoding="utf-8")), args.task_id
        )
        day, _, payload = build_workout(plan)
        if not args.apply:
            print(
                json.dumps(
                    {"dryRun": True, "date": day.isoformat(), "workout": payload},
                    ensure_ascii=False,
                    indent=2,
                )
            )
            return 0
        if day < datetime.now(ZoneInfo("Asia/Shanghai")).date():
            raise ValueError("Refusing to schedule a past workout")
        if not args.tokenstore or not args.tokenstore.is_file():
            raise ValueError("--apply requires an existing private --tokenstore file")
        if args.tokenstore.stat().st_mode & 0o077:
            raise ValueError(
                "Token file permissions must be 0600 (or more restrictive)"
            )
        from backend.sync_garmin.auth import GarminClient

        client = GarminClient.from_tokenstore(args.tokenstore, is_cn=args.is_cn)
        try:
            result = sync_workout(client.raw, plan)
        finally:
            client.persist_tokenstore()
        print(json.dumps(result, ensure_ascii=False))
        return 0
    except (KeyError, TypeError, ValueError, RuntimeError, OSError) as exc:
        # Garmins's HTTP errors may include private request details; avoid dumping raw exceptions for live runs.
        if args.apply:
            print(
                f"Sync stopped ({type(exc).__name__}); inspect Garmin Connect before retrying. No secret printed.",
                file=sys.stderr,
            )
        else:
            print(f"Invalid workout: {exc}", file=sys.stderr)
        return 1
    except Exception as exc:
        print(
            f"Sync stopped ({type(exc).__name__}); inspect Garmin Connect before retrying.",
            file=sys.stderr,
        )
        return 1


if __name__ == "__main__":
    sys.exit(main())
