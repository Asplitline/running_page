import { useEffect, useRef } from 'react';
import type { Activity } from '@/data/types';
import { RUNS_PER_PAGE, type AnalysisQuery } from '@/lib/pageQuery';
import { filterRuns, MIN_KM_OPTIONS } from '@/lib/runArchive';
import { dailyActivities } from '@/lib/trainingLog';
import { FilterGroup } from '@/components/ui/FilterGroup';
import { DayLogCard } from './DayLogCard';

// 日视图 — 全部跑步的入口：按距离、年份筛选，分批加载。
// 状态由调用方保存(URL 查询参数)，这里只负责展示和上报改动。

const ACTION_CLASS =
  'rounded-[var(--radius-pill)] border border-[var(--color-line)] bg-[var(--color-card)] px-5 py-2 text-[13px] text-[var(--color-ink)] outline-none transition-colors hover:border-[var(--color-accent)] focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]';

const DISTANCE_OPTIONS = MIN_KM_OPTIONS.map((km) => ({
  value: km,
  label: km === 0 ? '全部' : `${km}km+`,
}));

interface Props {
  activities: Activity[];
  years: number[]; // 有跑步记录的年份，最新在前
  query: Pick<AnalysisQuery, 'minKm' | 'year' | 'show'>;
  onFilter: (patch: Partial<Pick<AnalysisQuery, 'minKm' | 'year'>>) => void;
  onShow: (show: number) => void;
}

export const DayLogPanel = ({
  activities,
  years,
  query,
  onFilter,
  onShow,
}: Props) => {
  const listRef = useRef<HTMLDivElement>(null);
  // 点「再显示」后，焦点该落到的卡片序号
  const focusFrom = useRef<number | null>(null);

  const matched = filterRuns(activities, query);
  const shown = dailyActivities(matched, query.show);
  const remaining = matched.length - shown.length;

  // 按钮会被推走，最后一批时还会消失；把焦点交给第一张新卡片，键盘用户能接着往下走
  useEffect(() => {
    if (focusFrom.current === null) return;
    const card = listRef.current?.children[focusFrom.current];
    focusFrom.current = null;
    card?.querySelector('a')?.focus({ preventScroll: true });
  }, [shown.length]);

  if (years.length === 0) {
    return <p className="text-sm text-[var(--color-ink-3)]">暂无跑步记录</p>;
  }

  const yearOptions = [
    { value: null, label: '全部' },
    ...years.map((y) => ({ value: y, label: String(y) })),
  ];

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <FilterGroup
          label="距离"
          options={DISTANCE_OPTIONS}
          value={query.minKm}
          onChange={(minKm) => onFilter({ minKm })}
        />
        <FilterGroup
          label="年份"
          options={yearOptions}
          value={query.year}
          onChange={(year) => onFilter({ year })}
        />
        <p
          role="status"
          className="tnum text-xs text-[var(--color-ink-3)] sm:ml-auto"
        >
          共 {matched.length} 次
          {remaining > 0 && `，已显示最近 ${shown.length} 次`}
        </p>
      </div>

      {matched.length === 0 ? (
        <div className="mt-8 flex flex-col items-start gap-3">
          <p className="text-sm text-[var(--color-ink-2)]">
            {query.year === null ? '' : `${query.year} 年`}没有 {query.minKm}km
            以上的跑步
          </p>
          <button
            type="button"
            className={ACTION_CLASS}
            onClick={() => onFilter({ minKm: 0, year: null })}
          >
            清除筛选
          </button>
        </div>
      ) : (
        <div
          ref={listRef}
          className="mt-4 grid grid-cols-1 items-start gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        >
          {shown.map((a) => (
            <DayLogCard key={a.run_id} activity={a} />
          ))}
        </div>
      )}

      {remaining > 0 && (
        <div className="mt-6 flex justify-center">
          <button
            type="button"
            className={ACTION_CLASS}
            onClick={() => {
              focusFrom.current = shown.length;
              onShow(shown.length + RUNS_PER_PAGE);
            }}
          >
            再显示 {Math.min(RUNS_PER_PAGE, remaining)} 次
          </button>
        </div>
      )}
    </div>
  );
};
