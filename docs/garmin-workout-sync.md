# Garmin 课表同步 MVP

仅处理单次跑步训练，使用现有锁定版本 `garminconnect 0.3.7` 的 `upload_workout`、`get_workouts`、`get_workout_by_id`、`schedule_workout`、`get_scheduled_workouts`。接口是非官方接口，中国区账号的实际写入和 Forerunner 255 接收已于 2026-12-25 验证。本变更不修改现有活动同步、CI、凭据或依赖。

## 1. 无账号试运行

```bash
uv sync --frozen
uv run python -m backend.sync_garmin.workout_sync examples/garmin/5k-baseline.json
uv run python -m unittest discover -s tests -p test_workout_sync.py -v
```

试运行显示完整 Garmin 请求 JSON，不读取凭据、不联网。示例为 2026-12-26 的控制强度 5 km 基准测试，总距 7.5 km（1.5 km 热身 + 5 km 测试 + 1 km 放松），末公里由体感控制。仅在充分恢复、无雨、空气质量与路况适合时执行。

## 2. 在本地验证中国区真实写入

使用已经由本项目生成且有效的本地 `garmin_tokens.json`，保存在仓库外的私人目录，文件权限 0600；不要将 Token 粘贴到聊天、日志、命令参数、仓库或 Actions Cache。运行前暂停其他使用同一 refresh token 的同步进程，防止轮换冲突。没有有效本地 Token 时先按现有认证模块建立一次授权；不要通过读取其他系统的凭据来取得 Token。

```bash
uv run python -m backend.sync_garmin.workout_sync examples/garmin/5k-baseline.json \
  --is-cn --tokenstore "$HOME/.garminconnect/garmin_tokens.json" --apply
```

替换路径为实际本地 Token 文件。`--apply` 才会修改 Garmin 账号，且只创建/安排指定的课表。会先查询课表库及日历，再读回已创建课表验证距离、配速和步骤，最后核对日历；成功输出 `calendarVerified: true`，手表同步仍需本人检查。

打开 Garmin Connect 日历 → 12月26日，检查 5 个阶段及配速区间，手动同步 Forerunner 255，再在手表进入 跑步 → Training → Workouts 或训练日历确认。课表名称采用 `MM.DD 训练类型+距离`（可选 `displayName` 指定短标题），例如 `12.26 测试5K`、`12.29 轻松跑8K`、`12.31 节奏跑6K`、`01.03 长距离15K`、`01.05 间歇6×800m`。原有 RUN- 日期、计划ID与内容指纹保存在描述末行，供重复下发识别。

## 3. 幂等和边界

相同课表再次运行时复用已有模板，并检查已有排期；不同版本、重复模板、无法识别的日历响应均停止。仅当训练标识和结构均匹配时，允许原 ID 原地更新名称和描述，随后重新读回验证；不删除训练、不修改训练步骤。请保留名称日期前缀和描述中的 RUN- 标识。上传或排期请求报错时先检查 Connect 实际状态；网络错误可能发生在服务端已写入后。序列化执行，不支持并发下发。MVP 支持距离/时间及配速范围，暂未支持重复组、心率目标、力量课或训练取消的自动同步。原始计划文字不自动推断训练约束，支持从 runing 的 plans.json 中显式指定单个包含 workout 字段的跑步任务，例如：`uv run python -m backend.sync_garmin.workout_sync ../runing/plans.json --task-id w52-5`。增加 `--apply` 及相同的认证参数才实际下发。

后续在私有持久化存储中统一认证并串行读写；中国区实测已成功，当前仍保持手动触发。现有 Actions Cache 保存认证文件的做法应迁移，避免敏感信息进入缓存。

## 4. GitHub Actions 手动测试（中国区）

在 [Run Data Sync](https://github.com/Asplitline/running_page/actions/workflows/run_data_sync.yml) 页面选择 **Run workflow**，分支选 `master`：

| `workout_action` | 执行内容 |
| --- | --- |
| `none`（默认） | 保留正常活动同步流程 |
| `preview` | 运行离线测试、输出课表 JSON，不加载 Garmin Token |
| `apply` | 复用既有中国区 Token，仅下发仓库内的 12/26 测试课表，验证云端日历 |

真实下发时保持 `dry_run=false`，选 `apply`。先执行 `preview` 完成参数核查，再手动执行 `apply`。不支持通过工作流输入任意路径或任意课表。真实模式不执行活动下载、数据提交或 Pages 发布。成功日志应有 `calendarVerified: true`；手表仍需通过 Garmin Connect 同步并人工检查。

活动同步与真实课表下发共用 `garmin-cn-token` 并发组，按队列串行运行。测试复用原有 Secret、Token 文件与缓存流程；没有新增凭据存储或扩大权限。原有 Actions Cache 存储明文认证文件的风险仍存在，后续应迁移至安全持久化存储（并轮换旧凭据），此 PR 不改变现有认证机制。非 GitHub Actions 的本地同步仍须避免与工作流同时刷新同一 Token。

参考：[Garmin Connect 0.3.7](https://github.com/cyberjunky/python-garminconnect/tree/0.3.7)、[GitHub Cache 安全说明](https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching)。

## 5. 已验证闭环（2026-12-25）

- 手动触发 master 的 Run Data Sync：`workout_action=apply`，`dry_run=false`。默认 `none` 只同步活动。
- 工作流复用中国区认证，先读课表列表和日历，再写入、回读训练和安排日期；真实下发模式跳过活动下载和页面发布。
- [成功运行](https://github.com/Asplitline/running_page/actions/runs/51747993501)：`Apply Garmin 5 km workout (CN)` 成功，`calendarVerified=true`，训练日期 2026-12-26；`deviceSyncVerified=false` 表示脚本无法验证手表端。
- 手机 Garmin Connect → 日历 → 12 月 26 日，或 更多 → 训练和计划 → 训练课程；同步 Forerunner 255。用户已确认接收成功。
- 原始名称为 `RUN-20261226-w52-5-0818612737`，旧可读名称 `12月26日 5km速度测试` 亦兼容。改名版本合并后再次执行同一 `apply`，应复用原训练 ID、保留步骤和日历，名称变为 `12.26 测试5K`。真实改名需核对成功日志和手机、手表刷新结果。
