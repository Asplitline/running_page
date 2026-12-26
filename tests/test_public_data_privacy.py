"""公开仓库的隐私底线:入库的数据里不得出现轨迹坐标。"""

import json
import sqlite3
import subprocess
from pathlib import Path

from backend.sync_garmin import sync as sync_mod


def test_no_raw_track_files_tracked():
    files = subprocess.run(
        ["git", "ls-files"], capture_output=True, text=True, check=True
    ).stdout.splitlines()

    assert not [f for f in files if f.lower().endswith((".gpx", ".tcx", ".fit"))]


def test_published_json_has_no_coordinates():
    for path in (
        "frontend/src/static/activities.json",
        "src/static/activities.json",
    ):
        activities = json.loads(Path(path).read_text())
        assert not [a for a in activities if a.get("summary_polyline")], path


def test_database_has_no_coordinate_column():
    db = sqlite3.connect("file:backend/data.db?mode=ro", uri=True)
    columns = {row[1] for row in db.execute("pragma table_info(activities)")}

    assert "has_gps" in columns
    assert "summary_polyline" not in columns


def test_imported_ids_only_count_when_asked(monkeypatch, tmp_path):
    """CI 没有 GPX,靠 imported.json 去重;本地则要能补下缺失的 GPX 归档。"""
    monkeypatch.setattr(sync_mod, "load_synced_file_list", lambda: ["1.gpx"])
    (tmp_path / "2.gpx").touch()

    assert set(sync_mod.get_downloaded_ids(tmp_path)) == {"2"}
    assert set(sync_mod.get_downloaded_ids(tmp_path, skip_imported=True)) == {"1", "2"}
