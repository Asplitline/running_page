"""gh-pages workflow 的静态约束。

上传产物后立刻部署,产物列表可能还没更新,会偶发
"No artifacts named ... were found"(actions/deploy-pages#451)。
构建与部署必须分成两个 job,且两端产物名一致。
"""

from pathlib import Path

import pytest
import yaml

WORKFLOW = Path(".github/workflows/gh-pages.yml")


@pytest.fixture(scope="module")
def jobs():
    return yaml.safe_load(WORKFLOW.read_text())["jobs"]


def _find(jobs, action):
    return next(
        (name, step)
        for name, job in jobs.items()
        for step in job["steps"]
        if step.get("uses", "").startswith(action)
    )


def test_deploy_runs_in_separate_job_after_build(jobs):
    build, upload = _find(jobs, "actions/upload-pages-artifact@")
    deploy, deployment = _find(jobs, "actions/deploy-pages@")

    assert build != deploy
    assert build in jobs[deploy]["needs"]
    # 两个 action 的默认产物名都是 github-pages
    assert upload["with"].get("name", "github-pages") == deployment.get("with", {}).get(
        "artifact_name", "github-pages"
    )


def test_only_deploy_job_can_publish(jobs):
    build, _ = _find(jobs, "actions/upload-pages-artifact@")
    deploy, _ = _find(jobs, "actions/deploy-pages@")

    assert jobs[build]["permissions"] == {"contents": "read"}
    assert jobs[deploy]["permissions"] == {"pages": "write", "id-token": "write"}
