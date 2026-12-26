"""run_data_sync workflow 的静态约束。

保住三件容易在后续改动中被破坏的事:
  1. token 走文件模式(否则轮换值丢失,30 天后必挂)
  2. token 缓存无条件回存(否则同步失败时新 token 丢失,错误会一直重复)
  3. 数据提交走白名单且核验无 token 文件(否则 token 泄露进仓库)
"""

from pathlib import Path

import pytest
import yaml

WORKFLOW = Path(".github/workflows/run_data_sync.yml")


@pytest.fixture(scope="module")
def sync_steps():
    data = yaml.safe_load(WORKFLOW.read_text())
    return data["jobs"]["sync"]["steps"]


def _step(steps, name):
    for st in steps:
        if st.get("name") == name:
            return st
    raise AssertionError(f"步骤不存在: {name}")


def test_sync_uses_tokenstore_file_mode(sync_steps):
    """必须传 --tokenstore;走位置参数串会绕开库的回写逻辑。"""
    run = _step(sync_steps, "Run sync Garmin CN script")["run"]

    assert "--tokenstore" in run
    # GPX 不入库,CI 少了这个参数会每天全量重下
    assert "--skip-imported" in run
    assert "GARMIN_SECRET_STRING_CN" not in run


def test_token_cache_restored_before_sync(sync_steps):
    """恢复必须在同步之前,否则拿不到上次轮换的 token。"""
    names = [st.get("name") for st in sync_steps]

    assert names.index("Restore Garmin token cache") < names.index(
        "Run sync Garmin CN script"
    )


def test_token_cache_saved_unconditionally(sync_steps):
    """同步失败也要回存 —— 刷新出的新 token 不能丢,否则同一错误无限重复。"""
    seal = _step(sync_steps, "Seal Garmin token file")
    save = _step(sync_steps, "Save Garmin token cache")

    assert seal["if"].startswith("always()")
    assert save["if"].startswith("always()")


def test_token_cache_holds_ciphertext_only(sync_steps):
    """公开仓库的缓存能被 fork PR 读到,明文目录不得进缓存。"""
    for st in sync_steps:
        if st.get("uses", "").startswith("actions/cache"):
            paths = st["with"]["path"].split()
            assert ".garmin_token" not in paths, st["name"]


def test_cache_key_is_unique_per_run(sync_steps):
    """GitHub 不覆盖已存在的 cache key,必须带 run_id 保证唯一。"""
    save = _step(sync_steps, "Save Garmin token cache")
    restore = _step(sync_steps, "Restore Garmin token cache")

    assert "github.run_id" in save["with"]["key"]
    assert "github.run_attempt" in save["with"]["key"]
    # 恢复靠前缀回退到最近一份
    assert "restore-keys" in restore["with"]


def test_push_uses_explicit_allowlist(sync_steps):
    """禁止 git add . —— token 目录一旦被 gitignore 遗漏就会泄露。"""
    run = _step(sync_steps, "Push new runs")["run"]
    # 只看实际命令,注释里出现 "git add ." 是在解释为何不用它
    commands = [
        ln.strip()
        for ln in run.splitlines()
        if ln.strip() and not ln.strip().startswith("#")
    ]

    assert not any(c.startswith("git add .") for c in commands)
    assert not any("GPX_OUT" in c for c in commands)


def test_push_rejects_staged_token_files(sync_steps):
    """提交前核验暂存区无 token 文件,这是泄露的最后一道闸。"""
    run = _step(sync_steps, "Push new runs")["run"]

    assert "garmin_token" in run
    assert "拒绝提交" in run


def test_push_step_uses_strict_mode(sync_steps):
    """推送步骤必须 set -euo pipefail,避免静默继续。"""
    assert "set -euo pipefail" in _step(sync_steps, "Push new runs")["run"]


def test_token_dir_is_gitignored():
    """gitignore 是防泄露的第一层。"""
    assert ".garmin_token/" in Path(".gitignore").read_text()
