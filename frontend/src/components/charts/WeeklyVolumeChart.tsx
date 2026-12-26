import { averageWeekKm, type WeekKm } from '@/lib/stats';
import { formatKm } from '@/lib/format';
import { ChartEmpty } from './theme';

// 近 8 周跑量：先说结论 (最近 7 天比平均多还是少)，柱子和平均线作依据。
// 每根柱子都直接标数字，所以没有悬停提示。

interface Props {
  weeks: WeekKm[];
}

const BAR_AREA = 82; // 最高的柱子占绘图区的百分比，上面留给数字

// 上百公里时取整，窄屏上相邻两个数字才不会碰到
const barText = (km: number): string =>
  formatKm(km >= 100 ? Math.round(km) : km);

const shortDate = (iso: string): string => {
  const [, m, d] = iso.split('-');
  return `${Number(m)}/${Number(d)}`;
};

const weekEnd = (weekStart: string): string => {
  const d = new Date(weekStart);
  d.setUTCDate(d.getUTCDate() + 6);
  return d.toISOString().slice(0, 10);
};

const compareText = (km: number, average: number): string => {
  const diff = Math.round((km - average) * 10) / 10;
  if (diff === 0) return '和平均一样';
  return `比平均${diff > 0 ? '多' : '少'} ${formatKm(Math.abs(diff))} km`;
};

export const WeeklyVolumeChart = ({ weeks }: Props) => {
  const max = Math.max(0, ...weeks.map((w) => w.km));
  if (max === 0) return <ChartEmpty />;

  const latest = weeks[weeks.length - 1];
  const average = averageWeekKm(weeks);
  const heightOf = (km: number) => `${(km / max) * BAR_AREA}%`;

  return (
    <div className="@container flex flex-1 flex-col">
      <p className="text-[13px] text-[var(--color-ink-2)]">
        {shortDate(latest.weekStart)} – {shortDate(weekEnd(latest.weekStart))}{' '}
        这 7 天
      </p>
      <p className="mt-1 flex flex-wrap items-baseline gap-x-3">
        <span className="tnum text-2xl font-bold tracking-tight">
          {latest.km > 0 ? `${formatKm(latest.km)} km` : '没跑'}
        </span>
        <span className="text-[13px] text-[var(--color-ink-2)]">
          {compareText(latest.km, average)}
        </span>
      </p>

      <div className="relative mt-4 min-h-32 flex-1">
        <div
          aria-hidden
          className="absolute inset-x-0 border-t border-dashed border-[var(--color-ink-3)]"
          style={{ bottom: heightOf(average) }}
        />
        <ol className="relative flex h-full border-b border-[var(--color-line)]">
          {weeks.map((w) => (
            <li key={w.weekStart} className="relative flex-1">
              <span className="sr-only">
                {shortDate(w.weekStart)} 起的 7 天，
                {w.km > 0 ? `${formatKm(w.km)} km` : '没跑'}
              </span>
              <div
                className="absolute inset-x-0 bottom-0 mx-auto w-5 rounded-t-[3px]"
                style={{
                  height: heightOf(w.km),
                  background:
                    w === latest
                      ? 'var(--color-accent)'
                      : 'var(--color-climb-bar)',
                }}
              />
              {w.km > 0 && (
                <span
                  aria-hidden
                  className={`tnum absolute left-1/2 mb-1 -translate-x-1/2 whitespace-nowrap bg-[var(--color-card)] px-0.5 font-mono text-[11px] ${
                    w === latest
                      ? 'font-bold text-[var(--color-ink)]'
                      : 'text-[var(--color-ink-2)]'
                  }`}
                  style={{ bottom: heightOf(w.km) }}
                >
                  {barText(w.km)}
                </span>
              )}
            </li>
          ))}
        </ol>
      </div>

      <div
        aria-hidden
        className="tnum mt-1.5 flex font-mono text-[11px] text-[var(--color-ink-3)]"
      >
        {weeks.map((w, i) => (
          <span
            key={w.weekStart}
            // 卡片窄时隔一个显示，保证最近一周有日期
            className={`flex min-w-0 flex-1 justify-center whitespace-nowrap ${
              (weeks.length - 1 - i) % 2 ? '@sm:visible invisible' : ''
            }`}
          >
            {shortDate(w.weekStart)}
          </span>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-[var(--color-ink-3)]">
        虚线是这 {weeks.length} 周的平均 {formatKm(average)} km；日期是每 7
        天的第一天
      </p>
    </div>
  );
};
