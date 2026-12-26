import type { Activity } from '@/data/types';
import { isRun, yearOf } from './trainingLog';

// 按年份、距离、日期查找跑步的纯函数。口径：仅 type === 'Run'。

// 距离筛选档位 (公里下限)，0 = 不限
export const MIN_KM_OPTIONS = [0, 10, 20, 40] as const;
export type MinKm = (typeof MIN_KM_OPTIONS)[number];

export interface RunFilter {
  minKm: MinKm;
  year: number | null; // null = 全部年份
}

// 有跑步记录的年份，最新在前
export const runYears = (activities: Activity[]): number[] =>
  [...new Set(activities.filter(isRun).map(yearOf))].sort((a, b) => b - a);

// 用原始米数比较，不用四舍五入后的公里数：9.96km 不算 10km+
export const filterRuns = (
  activities: Activity[],
  { minKm, year }: RunFilter
): Activity[] =>
  activities.filter(
    (a) =>
      isRun(a) &&
      a.distance >= minKm * 1000 &&
      (year === null || yearOf(a) === year)
  );

// 某年每个跑步日的全部跑步，key = YYYY-MM-DD，同一天按开始时间升序
export const runsByDay = (
  activities: Activity[],
  year: number
): Map<string, Activity[]> => {
  const sorted = filterRuns(activities, { minKm: 0, year }).sort((a, b) =>
    a.start_date_local.localeCompare(b.start_date_local)
  );
  const map = new Map<string, Activity[]>();
  for (const a of sorted) {
    const date = a.start_date_local.slice(0, 10);
    map.set(date, [...(map.get(date) ?? []), a]);
  }
  return map;
};
