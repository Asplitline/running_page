import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Activity } from '@/data/types';
import { formatDate, formatDuration, formatPace, toKm } from '@/lib/format';
import { paceSeconds } from '@/lib/analytics';
import { HR_ZONES } from '@/design/tokens';
import { SplitDeviationChart } from '@/components/charts/SplitDeviationChart';
import { splitRunName } from '@/lib/recentRuns';
import {
  latestRun,
  splitSeconds,
  splitRange,
  comparePeers,
  paceRank,
  PEER_WINDOW_DAYS,
  STEADY_THRESHOLD,
} from '@/lib/latestRun';

// 首页"最近跑步" — 三段等宽：这一次 / 同类型对比 / 强度分布。
//
// 取代原先的 20 条流水列表。20 条同构记录本身不承载信息 (没人会读第 14 条
// 跑了多少公里),真正被看的只有最新一次;而"这次算好还是一般"需要参照系，
// 列表给不了。三段各答一问：跑了什么、比同类如何、有多累。
// 周跑量不在这里画：上面的「每周跑量」卡已经有同一张图。
//
// 三段等宽而非左重右轻：每段都是独立问题，没有主次。

interface Props {
  activities: Activity[];
}

const SectionLabel = ({
  children,
  aux,
}: {
  children: ReactNode;
  aux?: ReactNode;
}) => (
  <p className="flex items-baseline justify-between gap-2 font-mono text-[10.5px] uppercase tracking-wide text-[var(--color-ink-3)]">
    <span>{children}</span>
    {aux && <span className="tnum normal-case tracking-normal">{aux}</span>}
  </p>
);

const LatestRunPanel = ({ activities }: Props) => {
  const run = latestRun(activities);
  if (!run) return null;

  const { place, workout } = splitRunName(run.name);
  const pace = paceSeconds(run);
  const splits = splitSeconds(run);
  const hasSplits = splits.length > 0 && pace != null;
  const peers = comparePeers(run, activities);
  const range = splitRange(run);

  // 各心率区间的时长。老数据没有这一项，退回只显示峰值心率
  const zoneSeconds = new Map(
    (run.hr_zones ?? []).map((z) => [z.zone, z.seconds])
  );
  const maxZoneSeconds = Math.max(...zoneSeconds.values(), 0);

  // 无同类型参照时退回全体排名 —— 只说"配速很稳"读者无从判断快慢，
  // 缺的正是相对水平这一维。
  const rank = peers ? null : paceRank(run, activities);
  const steady = range != null && range <= STEADY_THRESHOLD;

  const timeText = run.start_date_local.slice(11, 16);

  return (
    <div className="grid overflow-hidden rounded-[var(--radius-card)] border border-[var(--color-line)] bg-[var(--color-card)] lg:grid-cols-3">
      {/* 1 — 这一次 */}
      <section className="border-b border-[var(--color-line)] p-5 lg:border-b-0 lg:border-r">
        <p className="flex items-center gap-2 font-mono text-[11px] text-[var(--color-ink-3)]">
          <span className="rounded-[var(--radius-pill)] bg-[var(--color-accent-solid)] px-2 py-0.5 text-[10.5px] uppercase tracking-wide text-white">
            最新
          </span>
          <span className="tnum">
            {formatDate(run.start_date_local)} {timeText}
          </span>
        </p>

        <div className="mt-3 flex items-baseline gap-2.5">
          <Link
            to={`/runs/${run.run_id}`}
            className="text-lg font-bold tracking-tight underline-offset-4 hover:underline"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {place}
          </Link>
          {workout && (
            <span className="shrink-0 rounded-[var(--radius-pill)] border border-[var(--color-line)] bg-[var(--color-card-2)] px-2 py-0.5 font-mono text-[10.5px] text-[var(--color-ink-2)]">
              {workout}
            </span>
          )}
        </div>

        <div className="mt-4 flex items-end gap-1.5 leading-[0.8]">
          <span
            className="tnum text-[40px] font-extrabold tracking-tight"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {toKm(run.distance).toFixed(1)}
          </span>
          <span className="pb-1 text-sm font-semibold text-[var(--color-ink-3)]">
            km
          </span>
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-[var(--color-line)] pt-4">
          <div>
            <dt className="font-mono text-[10.5px] uppercase tracking-wide text-[var(--color-ink-3)]">
              配速
            </dt>
            <dd className="tnum mt-1 font-mono text-[15px] font-bold">
              {pace ? `${formatPace(pace)}/km` : '--'}
            </dd>
          </div>
          <div>
            <dt className="font-mono text-[10.5px] uppercase tracking-wide text-[var(--color-ink-3)]">
              用时
            </dt>
            <dd className="tnum mt-1 font-mono text-[15px] font-bold">
              {formatDuration(run.moving_time)}
            </dd>
          </div>
        </dl>
      </section>

      {/* 2 — 同类型对比;无参照时退回分段配速图 */}
      <section className="border-b border-[var(--color-line)] p-5 lg:border-b-0 lg:border-r">
        {peers ? (
          <>
            <SectionLabel aux={`${peers.sample} 次历史`}>
              对比同类「{peers.workout}」
            </SectionLabel>
            <dl className="mt-4 flex flex-col gap-3.5">
              <div>
                <dt className="font-mono text-[10.5px] uppercase tracking-wide text-[var(--color-ink-3)]">
                  本次配速
                </dt>
                <dd className="tnum mt-1 flex items-baseline gap-2 font-mono text-[15px] font-bold">
                  {pace ? formatPace(pace) : '--'}
                  {peers.paceDelta !== 0 && (
                    <span
                      className={`text-[11px] font-medium ${
                        peers.paceDelta > 0
                          ? 'text-[var(--color-z1-ink)]'
                          : 'text-[var(--color-ink-2)]'
                      }`}
                    >
                      {peers.paceDelta > 0 ? '快' : '慢'}{' '}
                      {Math.abs(peers.paceDelta)} 秒
                    </span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="font-mono text-[10.5px] uppercase tracking-wide text-[var(--color-ink-3)]">
                  历史均配
                </dt>
                <dd className="tnum mt-1 font-mono text-[15px] font-bold text-[var(--color-ink-3)]">
                  {formatPace(peers.peerPace)}
                </dd>
              </div>
              {peers.hrDelta != null && run.average_heartrate && (
                <>
                  <div>
                    <dt className="font-mono text-[10.5px] uppercase tracking-wide text-[var(--color-ink-3)]">
                      本次心率
                    </dt>
                    <dd className="tnum mt-1 flex items-baseline gap-2 font-mono text-[15px] font-bold">
                      {run.average_heartrate}
                      {peers.hrDelta !== 0 && (
                        <span
                          className={`text-[11px] font-medium ${
                            peers.hrDelta > 0
                              ? 'text-[var(--color-z1-ink)]'
                              : 'text-[var(--color-ink-3)]'
                          }`}
                        >
                          {peers.hrDelta > 0 ? '低' : '高'}{' '}
                          {Math.abs(peers.hrDelta)}
                        </span>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-mono text-[10.5px] uppercase tracking-wide text-[var(--color-ink-3)]">
                      历史均心率
                    </dt>
                    <dd className="tnum mt-1 font-mono text-[15px] font-bold text-[var(--color-ink-3)]">
                      {peers.peerHr}
                    </dd>
                  </div>
                </>
              )}
            </dl>
          </>
        ) : (
          <>
            <SectionLabel
              aux={
                rank
                  ? `近 ${PEER_WINDOW_DAYS} 天 ${rank.total} 次里第 ${rank.rank} 快`
                  : undefined
              }
            >
              {hasSplits ? '每公里配速' : '本次概况'}
            </SectionLabel>
            {hasSplits ? (
              <SplitDeviationChart splits={splits} average={pace} />
            ) : (
              <p className="mt-4 font-mono text-xs text-[var(--color-ink-3)]">
                暂无分段数据
              </p>
            )}
            <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-[var(--color-line)] pt-4">
              <div>
                <dt className="font-mono text-[10.5px] uppercase tracking-wide text-[var(--color-ink-3)]">
                  平均心率
                </dt>
                <dd className="tnum mt-1 font-mono text-[15px] font-bold">
                  {run.average_heartrate || '--'}
                </dd>
              </div>
              <div>
                <dt className="font-mono text-[10.5px] uppercase tracking-wide text-[var(--color-ink-3)]">
                  步频
                </dt>
                <dd className="tnum mt-1 font-mono text-[15px] font-bold">
                  {run.average_cadence || '--'}
                </dd>
              </div>
            </dl>
          </>
        )}
      </section>

      {/* 3 — 强度分布 */}
      <section className="bg-[var(--color-card-2)] p-5">
        <SectionLabel>强度分布 · 心率区间</SectionLabel>
        {maxZoneSeconds > 0 ? (
          <ul className="mt-4 flex flex-col gap-2">
            {HR_ZONES.map((z) => {
              const seconds = zoneSeconds.get(z.zone) ?? 0;
              return (
                <li
                  key={z.key}
                  className="tnum grid grid-cols-[4.5em_1fr_4em] items-center gap-2 font-mono text-[11px] text-[var(--color-ink-2)]"
                >
                  <span>
                    Z{z.zone} {z.label}
                  </span>
                  <span className="h-2 overflow-hidden rounded-[var(--radius-pill)] bg-[var(--color-line)]">
                    <span
                      className="block h-full rounded-[var(--radius-pill)]"
                      style={{
                        width: `${(seconds / maxZoneSeconds) * 100}%`,
                        background: z.color,
                      }}
                    />
                  </span>
                  <span className="text-right">
                    {Math.round(seconds / 60)} 分钟
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="tnum mt-4 font-mono text-xs text-[var(--color-ink-3)]">
            {run.max_heartrate
              ? `峰值心率 ${Math.round(run.max_heartrate)} bpm`
              : '暂无心率数据'}
          </p>
        )}

        {steady && (
          <p className="tnum mt-5 border-t border-[var(--color-line)] pt-4 text-[13px] text-[var(--color-ink-2)]">
            全程配速很稳，最快和最慢的一公里只差 {range} 秒
          </p>
        )}
      </section>
    </div>
  );
};

export default LatestRunPanel;
