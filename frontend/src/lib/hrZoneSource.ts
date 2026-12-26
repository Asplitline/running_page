import type { Activity, HrZoneSeconds } from '@/data/types';
import { hasZoneBoundaries } from '@/design/tokens';

// 一次跑步该用哪套心率分区。2026-08 以前的记录没有佳明分区，
// 按年龄估算又明显偏低 (估 191，实际跑到过 202)，会把阈值跑标成极限，
// 所以借用最近一次有分区的跑步。

export interface HrZoneSource {
  zones: HrZoneSeconds[] | null; // null = 全部记录都没有分区，只能按年龄估算
  borrowedFrom: string | null; // 分区借自哪天 (YYYY-MM-DD)；用的是自己的则为 null
}

export const hrZoneSource = (
  activity: Activity,
  activities: Activity[]
): HrZoneSource => {
  if (activity.hr_zones && hasZoneBoundaries(activity.hr_zones)) {
    return { zones: activity.hr_zones, borrowedFrom: null };
  }
  const latest = activities.reduce<Activity | null>(
    (best, a) =>
      hasZoneBoundaries(a.hr_zones) &&
      (!best || a.start_date_local > best.start_date_local)
        ? a
        : best,
    null
  );
  return {
    zones: latest?.hr_zones ?? null,
    borrowedFrom: latest?.start_date_local.slice(0, 10) ?? null,
  };
};
