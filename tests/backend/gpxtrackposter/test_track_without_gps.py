"""无 GPS 跑步(跑步机/室内):佳明缺部分汇总字段时,活动不能被丢弃。"""

import datetime

import pytest

from backend.gpxtrackposter.track_loader import load_gpx_file

SUMMARY = {
    "start_time": "2026-12-01T10:00:00+00:00",
    "end_time": "2026-12-01T10:30:00+00:00",
    "distance": "5000",
    "average_hr": "140",
    "average_speed": "2.7",
    "moving_time": "1700",
    "elapsed_time": "1810",
}


def _load(tmp_path, **overrides):
    fields = {**SUMMARY, **overrides}
    extensions = "".join(f"<{k}>{v}</{k}>" for k, v in fields.items())
    path = tmp_path / "1.gpx"
    path.write_text(
        '<?xml version="1.0"?>'
        '<gpx version="1.1" creator="t" xmlns="http://www.topografix.com/GPX/1/1">'
        f"<extensions>{extensions}</extensions>"
        "<trk><trkseg/></trk></gpx>"
    )
    return load_gpx_file(str(path)).to_namedtuple()


def test_complete_summary_is_kept_as_is(tmp_path):
    run = _load(tmp_path)

    assert run.distance == 5000
    assert run.average_speed == 2.7
    assert run.moving_time == datetime.timedelta(seconds=1700)
    assert run.elapsed_time == datetime.timedelta(seconds=1810)


@pytest.mark.parametrize("missing", ["moving_time", "elapsed_time"])
def test_missing_duration_falls_back_to_start_end_span(tmp_path, missing):
    run = _load(tmp_path, **{missing: ""})

    assert getattr(run, missing) == datetime.timedelta(minutes=30)
    # 排在缺失字段后面解析的字段也要完整
    assert run.distance == 5000
    assert run.average_heartrate == 140


def test_missing_average_speed_keeps_activity(tmp_path):
    run = _load(tmp_path, average_speed="")

    assert run.average_speed == 0
    assert run.distance == 5000
    assert run.moving_time == datetime.timedelta(seconds=1700)
