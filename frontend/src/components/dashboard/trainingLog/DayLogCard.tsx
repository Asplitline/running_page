import { useState } from 'react';
import { Link } from 'react-router-dom';
import { activities } from '@/data/activities';
import type { Activity } from '@/data/types';
import { hrZoneSource, type HrZoneSource } from '@/lib/hrZoneSource';
import { toKm, formatDuration, formatDate, formatPace } from '@/lib/format';
import { paceSeconds } from '@/lib/analytics';
import {
  SplitPager,
  SplitTable,
  splitPageCount,
} from '@/components/charts/SplitTable';
import { Tooltip } from '@/components/ui/Tooltip';
import { makeZoneResolver, OWNER_HR_MAX, type HrZone } from '@/design/tokens';

// 日视图卡片 — 对齐老前端 ActivityList 日视图的六项指标：
// 配速/用时/最快配速/平均心率/峰值心率/步频，附逐公里分段表格(表格+分页，对齐老前端)。
// 卡片在日视图里作为栅格单元使用，宽度由外层栅格决定，六项指标固定 3 列两行。

interface Props {
  activity: Activity;
}

const fastestPaceSeconds = (activity: Activity): number | null => {
  if (!activity.split_paces?.length) return null;
  return Math.min(...activity.split_paces.map((s) => s.pace_seconds));
};

// 心率强度标签的判读依据。有佳明分区时按佳明的下界说 (借来的要写明)，没有才说估算百分比
const zoneTooltipText = (
  activity: Activity,
  zone: HrZone,
  { zones, borrowedFrom }: HrZoneSource
): string => {
  const avgHr = Math.round(activity.average_heartrate ?? 0);
  const boundary = zones?.find(
    (z) => z.zone === zone.zone && z.low_boundary > 0
  );
  const basis = boundary
    ? `${borrowedFrom ? `这次没有佳明分区，借用 ${borrowedFrom} 的` : '佳明心率分区'}：Z${zone.zone} 从 ${boundary.low_boundary} bpm 起`
    : `估算 HRmax：220 − 年龄（约 ${OWNER_HR_MAX} bpm），本次约 ${Math.round((avgHr / OWNER_HR_MAX) * 100)}%`;
  return `标签依据：本次平均心率 ${avgHr} bpm\n${basis}\n结果：Z${zone.zone} ${zone.label}`;
};

const Metric = ({
  label,
  value,
  unit,
  tone,
}: {
  label: string;
  value: string;
  unit?: string;
  tone?: string;
}) => (
  <div>
    <div className="font-mono text-[10.5px] uppercase tracking-wide text-[var(--color-ink-3)]">
      {label}
    </div>
    <div
      className="tnum mt-1 text-lg font-bold tracking-tight"
      style={tone ? { color: tone } : undefined}
    >
      {value}
      {unit && (
        <span className="ml-0.5 text-xs font-normal text-[var(--color-ink-3)]">
          {unit}
        </span>
      )}
    </div>
  </div>
);

export const DayLogCard = ({ activity }: Props) => {
  const [splitPage, setSplitPage] = useState(0);
  const splitPages = splitPageCount(activity.split_paces?.length ?? 0);
  const hasPager = splitPages > 1;
  const fastest = fastestPaceSeconds(activity);
  const pace = paceSeconds(activity);
  const zoneSource = hrZoneSource(activity, activities);
  const resolveZone = makeZoneResolver(zoneSource.zones, OWNER_HR_MAX);
  const avgHrZone = resolveZone(activity.average_heartrate ?? 0);
  const maxHrZone = resolveZone(activity.max_heartrate ?? 0);

  return (
    <div className="flex flex-col rounded-[var(--radius-card)] border border-[var(--color-line)] bg-[var(--color-card)] transition-colors has-[a:hover]:border-[var(--color-accent)]">
      <Link
        to={`/runs/${activity.run_id}`}
        className={`block flex-1 rounded-[var(--radius-card)] p-4 sm:p-5 ${hasPager ? 'pb-0 sm:pb-0' : ''}`}
      >
        <div className="flex items-baseline justify-between gap-3">
          <div className="min-w-0">
            <p className="tnum font-mono text-[11px] text-[var(--color-ink-3)]">
              {formatDate(activity.start_date_local)}
            </p>
            <h2 className="mt-0.5 text-base font-semibold">{activity.name}</h2>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {avgHrZone && (
              <Tooltip
                content={
                  <span className="whitespace-pre-line font-mono text-[11px]">
                    {zoneTooltipText(activity, avgHrZone, zoneSource)}
                  </span>
                }
              >
                <span
                  className="whitespace-nowrap rounded-[var(--radius-pill)] px-2 py-0.5 font-mono text-[10.5px] text-white"
                  // 徽章底承载白字，用压深版：Z3 黄底白字仅 1.85:1
                  style={{ background: avgHrZone.solidColor }}
                >
                  {avgHrZone.label}
                </span>
              </Tooltip>
            )}
            <span className="tnum text-xl font-bold">
              {toKm(activity.distance)}
              <span className="ml-0.5 text-xs font-normal text-[var(--color-ink-3)]">
                km
              </span>
            </span>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-x-4 gap-y-2.5 sm:mt-4 sm:gap-y-3">
          <Metric
            label="配速"
            value={pace !== null ? formatPace(pace) : '--'}
            unit="/km"
          />
          <Metric label="用时" value={formatDuration(activity.moving_time)} />
          <Metric
            label="最快配速"
            value={fastest != null ? formatPace(fastest) : '--'}
            unit="/km"
          />
          <Metric
            label="平均心率"
            value={
              activity.average_heartrate
                ? String(Math.round(activity.average_heartrate))
                : '--'
            }
            unit="bpm"
            tone={avgHrZone?.inkColor}
          />
          <Metric
            label="峰值心率"
            value={
              activity.max_heartrate
                ? String(Math.round(activity.max_heartrate))
                : '--'
            }
            unit="bpm"
            tone={maxHrZone?.inkColor}
          />
          <Metric
            label="步频"
            value={
              activity.average_cadence
                ? String(Math.round(activity.average_cadence))
                : '--'
            }
            unit="spm"
          />
        </div>

        {activity.split_paces && activity.split_paces.length > 0 && (
          <div className="mt-4">
            <SplitTable
              splitPaces={activity.split_paces}
              splitHeartRates={activity.split_heart_rates}
              resolveZone={resolveZone}
              page={splitPage}
            />
          </div>
        )}
      </Link>
      {/* 必须在链接外面：链接里的按钮会触发原生跳转，整页刷新到详情 */}
      {hasPager && (
        <div className="px-4 pb-4 pt-2 sm:px-5 sm:pb-5">
          <SplitPager
            page={splitPage}
            totalPages={splitPages}
            onPage={setSplitPage}
          />
        </div>
      )}
    </div>
  );
};
