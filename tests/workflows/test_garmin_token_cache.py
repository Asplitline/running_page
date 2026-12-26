"""token 缓存加解密脚本的行为契约:缓存里只有密文,换 Secret 后自动改用新值。"""

import json
import os
import shutil
import subprocess
from pathlib import Path

import pytest

SCRIPT = Path(".github/scripts/garmin_token_cache.sh").resolve()
TOKEN = Path(".garmin_token/garmin_tokens.json")
AUDIT = Path(".garmin_token/garmin_token_audit.json")
SEALED = Path(".garmin_token_sealed/token.enc")


def _token(refresh):
    return json.dumps({"di_token": "a" * 600, "di_refresh_token": refresh})


@pytest.fixture
def run(tmp_path):
    def _run(action, secret):
        env = {**os.environ, "GARMIN_SECRET_STRING_CN": secret}
        return subprocess.run(
            [str(SCRIPT), action],
            cwd=tmp_path,
            env=env,
            capture_output=True,
            text=True,
            check=False,
        )

    return _run


def test_rotated_token_survives_via_ciphertext(run, tmp_path):
    secret = _token("initial")
    assert run("open", secret).returncode == 0
    assert (tmp_path / TOKEN).read_text() == secret

    rotated = _token("rotated")
    (tmp_path / TOKEN).write_text(rotated)
    (tmp_path / AUDIT).write_text("{}")
    assert run("seal", secret).returncode == 0
    assert b"rotated" not in (tmp_path / SEALED).read_bytes()

    shutil.rmtree(tmp_path / ".garmin_token")
    result = run("open", secret)
    assert result.returncode == 0
    assert (tmp_path / TOKEN).read_text() == rotated
    assert (tmp_path / AUDIT).exists()
    assert "rotated" not in result.stdout + result.stderr


def test_new_secret_replaces_old_cache(run, tmp_path):
    """两个 Secret 只有 600 字符之后不同,顺带确认密钥没有被截断。"""
    run("open", _token("old"))
    run("seal", _token("old"))

    assert run("open", _token("new")).returncode == 0
    assert (tmp_path / TOKEN).read_text() == _token("new")


def test_corrupt_cache_falls_back_to_secret(run, tmp_path):
    (tmp_path / SEALED).parent.mkdir()
    (tmp_path / SEALED).write_bytes(b"broken")

    assert run("open", _token("x")).returncode == 0
    assert (tmp_path / TOKEN).read_text() == _token("x")


def test_missing_secret_fails_loudly(run):
    result = run("open", "")

    assert result.returncode == 1
    assert "::error::" in result.stdout
