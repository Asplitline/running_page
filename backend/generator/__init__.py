import datetime
import sys

from backend.gpxtrackposter import track_loader
from backend.synced_data_file_logger import save_synced_data_file_list

from .db import Activity, init_db, update_or_create_activity

# 视为跑步的 type 取值。GPX 解析走 track.py 会把 "running" 归一成 "Run",
# FIT 走 sport 字段则可能保留小写原值,故两种写法都收
RUNNING_TYPES = frozenset({"run", "running", "trail_running", "virtual_run"})


def is_running_type(activity_type):
    """判断活动类型是否属于跑步。type 为空按跑步处理(旧数据默认值即 Run)。"""
    if not activity_type:
        return True
    return str(activity_type).strip().lower() in RUNNING_TYPES


class Generator:
    def __init__(self, db_path):
        self.session = init_db(db_path)
        self.only_run = False

    def sync_from_data_dir(self, data_dir, file_suffix="gpx", activity_title_dict={}):
        loader = track_loader.TrackLoader()
        tracks = loader.load_tracks(
            data_dir, file_suffix=file_suffix, activity_title_dict=activity_title_dict
        )
        print(f"load {len(tracks)} tracks")
        if not tracks:
            print("No tracks found.")
            return

        synced_files = []
        skipped_types = {}

        for t in tracks:
            # 本站只展示跑步。数据源可能返回骑行/徒步等类型(如佳明 API 未限定
            # activity_type),在落库口统一拦掉,避免污染 activities.json
            if not is_running_type(t.type):
                skipped_types[t.type] = skipped_types.get(t.type, 0) + 1
                continue
            created = update_or_create_activity(
                self.session, t.to_namedtuple(run_from=file_suffix)
            )
            if created:
                sys.stdout.write("+")
            else:
                sys.stdout.write(".")
            synced_files.extend(t.file_names)
            sys.stdout.flush()

        if skipped_types:
            detail = ", ".join(f"{k}x{v}" for k, v in sorted(skipped_types.items()))
            print(f"\nskip {sum(skipped_types.values())} non-running tracks ({detail})")

        save_synced_data_file_list(synced_files)

        self.session.commit()

    def sync_from_app(self, app_tracks):
        if not app_tracks:
            print("No tracks found.")
            return
        print("Syncing tracks '+' means new track '.' means update tracks")
        synced_files = []
        for t in app_tracks:
            created = update_or_create_activity(self.session, t)
            if created:
                sys.stdout.write("+")
            else:
                sys.stdout.write(".")
            if "file_names" in t:
                synced_files.extend(t.file_names)
            sys.stdout.flush()

        self.session.commit()

    def load(self):
        # if sub_type is not in the db, just add an empty string to it
        query = self.session.query(Activity).filter(Activity.distance > 0.1)
        if self.only_run:
            query = query.filter(Activity.type == "Run")

        activities = query.order_by(Activity.start_date_local)
        activity_list = []

        streak = 0
        last_date = None
        for activity in activities:
            # Determine running streak.
            date = datetime.datetime.strptime(
                activity.start_date_local,
                "%Y-%m-%d %H:%M:%S",  # type: ignore
            ).date()
            if last_date is None:
                streak = 1
            elif date == last_date:
                pass
            elif date == last_date + datetime.timedelta(days=1):
                streak += 1
            else:
                assert date > last_date
                streak = 1
            activity.streak = streak  # type: ignore
            last_date = date
            activity_list.append(activity.to_dict())

        return activity_list

    def get_old_tracks_ids(self):
        try:
            activities = self.session.query(Activity).all()
            return [str(a.run_id) for a in activities]
        except Exception as e:
            # pass the error
            print(f"something wrong with {e!s}")
            return []

    def get_old_tracks_dates(self):
        try:
            activities = (
                self.session.query(Activity)
                .order_by(Activity.start_date_local.desc())
                .all()
            )
            return [str(a.start_date_local) for a in activities]
        except Exception as e:
            # pass the error
            print(f"something wrong with {e!s}")
            return []
